import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ensureSlaPolicies } from "../../lib/tickets/server/sla-policies";
import { backfillMailboxTicketSerials } from "../../lib/tickets/server/ticket-number-backfill";
import {
  changeTicketStatus,
  createFollowUpTicket,
  ingestInboundEmail,
  ingestMailboxAuthoredMessage,
} from "../../lib/tickets/server/ticket-service";

describe("closed ticket follow-ups", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, {
      migrationsPath: "prisma/migrations",
    });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("creates a follow-up ticket when the customer replies to a closed ticket", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-follow-up",
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-closed", "msg-1"),
    );
    const admin = await prisma.user.create({
      data: {
        employeeId: "2061",
        name: "Admin User",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "ACTIVE",
      },
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "OPEN",
      actor: admin,
      reason: "Triage",
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "CLOSED",
      actor: admin,
      reason: "Done",
    });

    const reply = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-closed", "msg-2", {
        subject: "Re: Printer issue",
        textBody: "It is still broken.",
      }),
    );

    expect(reply.created).toBe(true);
    expect(reply.ticket.id).not.toBe(ticket.id);
    expect(reply.ticket.number).toBe("S-2");
    expect(reply.ticket.status).toBe("NEW");
    expect(reply.ticket.followUpOfId).toBe(ticket.id);
    expect(reply.ticket.gmailThreadId).toBe("th-closed");

    const parent = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });
    expect(parent.status).toBe("CLOSED");
    await expect(
      prisma.ticketMessage.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(1);
    await expect(
      prisma.ticketMessage.count({ where: { ticketId: reply.ticket.id } }),
    ).resolves.toBe(1);
    await expect(
      prisma.ticketAssignment.count({ where: { ticketId: reply.ticket.id } }),
    ).resolves.toBe(0);
  });

  it("rewrites a leftover PXC ticket onto the support serial before follow-up", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-pxc-leftover",
      },
    });
    await ensureSlaPolicies(prisma);
    const policy = await prisma.slaPolicy.findUniqueOrThrow({
      where: { priority: "HIGH" },
    });
    const due = new Date("2026-08-16T08:00:00.000Z");
    const parent = await prisma.ticket.create({
      data: {
        number: "PXC-000099",
        mailboxId: mailbox.id,
        gmailThreadId: "th-pxc",
        subject: "Legacy printer issue",
        customerEmail: "customer@example.com",
        customerName: "Jordan Blake",
        status: "CLOSED",
        priority: "HIGH",
        slaPolicyId: policy.id,
        firstResponseDueAt: due,
        resolutionDueAt: due,
        actionable: true,
        statusEvents: {
          create: { toStatus: "CLOSED", reason: "Seeded leftover" },
        },
      },
    });

    await backfillMailboxTicketSerials(prisma);

    const reply = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-pxc", "msg-pxc-follow-up", {
        subject: "Re: Legacy printer issue",
        textBody: "It is still broken.",
      }),
    );

    expect(reply.created).toBe(true);
    expect(reply.ticket.followUpOfId).toBe(parent.id);
    expect(reply.ticket.number).toBe("S-2");
    expect(reply.ticket.workstream).toBe("CLIENT_SUPPORT");
    const parentAfter = await prisma.ticket.findUniqueOrThrow({
      where: { id: parent.id },
    });
    expect(parentAfter.number).toBe("S-1");
    expect(parentAfter.workstream).toBe("CLIENT_SUPPORT");
  });

  it("does not create a follow-up for noise on a closed ticket", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-noise-closed",
      },
    });
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ooo", "m-ooo", {
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }),
    );
    expect(first.ticket.status).toBe("CLOSED");

    const noise = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ooo", "m-ooo-2", {
        subject: "Out of Office",
        textBody: "I am still away",
        autoSubmitted: "auto-replied",
      }),
    );

    expect(noise.ticket.id).toBe(first.ticket.id);
    expect(noise.ticket.status).toBe("CLOSED");
    await expect(prisma.ticket.count()).resolves.toBe(1);
  });

  it("creates a follow-up from a noise-closed ticket when the customer sends real work", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-ooo-then-work",
      },
    });
    const ooo = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ooo-work", "m-ooo", {
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }),
    );
    const work = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ooo-work", "m-work", {
        subject: "Please reprint",
        textBody: "The files are still wrong.",
      }),
    );

    expect(ooo.ticket.status).toBe("CLOSED");
    expect(work.ticket.id).not.toBe(ooo.ticket.id);
    expect(work.ticket.followUpOfId).toBe(ooo.ticket.id);
    expect(work.ticket.actionable).toBe(true);
    expect(work.ticket.status).toBe("NEW");
  });

  it("takes the actor when an agent creates a follow-up", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-ui-follow-up",
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ui", "msg-ui-1"),
    );
    const executive = await prisma.user.create({
      data: {
        employeeId: "1348",
        name: "Executive 1348",
        designation: "CS Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
      },
    });
    const admin = await prisma.user.create({
      data: {
        employeeId: "2061",
        name: "Admin User",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "ACTIVE",
      },
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "OPEN",
      actor: admin,
      reason: "Triage",
    });
    await prisma.ticketAssignment.create({
      data: {
        ticketId: ticket.id,
        assigneeId: executive.id,
        source: "ADMIN",
      },
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "CLOSED",
      actor: admin,
      reason: "Done",
    });

    const followUp = await createFollowUpTicket(prisma, {
      ticketId: ticket.id,
      actor: executive,
    });

    expect(followUp.followUpOfId).toBe(ticket.id);
    expect(followUp.assignment?.assigneeId).toBe(executive.id);
  });

  it("does not attach mailbox-authored mail to a closed ticket", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-authored-closed",
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-authored", "msg-in"),
    );
    const admin = await prisma.user.create({
      data: {
        employeeId: "2061",
        name: "Admin User",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "ACTIVE",
      },
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "CLOSED",
      actor: admin,
      reason: "Done",
    });

    const result = await ingestMailboxAuthoredMessage(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-authored",
      gmailMessageId: "msg-out",
      subject: "Re: Printer issue",
      customerEmail: "support@pixofix.test",
      fromAddress: "support@pixofix.test",
      toAddresses: ["customer@example.com"],
      textBody: "Closing this out.",
      sentAt: new Date("2026-08-16T01:00:00.000Z"),
    });

    expect(result.skipped).toBe(true);
    expect(result.ticket).toBeNull();
  });
});

function inbound(
  mailboxId: string,
  threadId: string,
  messageId: string,
  extra: Partial<{
    subject: string;
    textBody: string;
    autoSubmitted: string;
  }> = {},
) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: extra.subject ?? "Printer issue",
    customerEmail: "customer@example.com",
    customerName: "Jordan Blake",
    fromAddress: "customer@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: extra.textBody ?? "The printer is offline.",
    autoSubmitted: extra.autoSubmitted,
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
