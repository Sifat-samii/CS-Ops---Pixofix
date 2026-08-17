import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  assignTicket,
  changeTicketStatus,
  ingestInboundEmail,
  listTicketsForUser,
  recordAgentReply,
} from "../../lib/tickets/server/ticket-service";

describe("ticket persistence and authorization", () => {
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

  it("creates sequential ticket numbers and ignores duplicate Gmail messages", async () => {
    const mailbox = await createMailbox(prisma);
    const first = await ingestInboundEmail(prisma, inbound(mailbox.id, "t1", "m1"));
    const duplicate = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "t1", "m1"),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "t2", "m2", { subject: "Second" }),
    );

    expect(first.created).toBe(true);
    expect(first.ticket.number).toBe("PXC-000001");
    expect(duplicate.created).toBe(false);
    expect(duplicate.ticket.id).toBe(first.ticket.id);
    expect(second.ticket.number).toBe("PXC-000002");
    await expect(prisma.ticket.count()).resolves.toBe(2);
    await expect(prisma.ticketMessage.count()).resolves.toBe(2);
  });

  it("reopens a resolved ticket and writes status audit when the customer replies", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-reopen", "msg-1"),
    );
    const admin = await createUser(prisma, "ADMIN");
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "OPEN",
      actor: admin,
      reason: "Triage",
    });
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "RESOLVED",
      actor: admin,
      reason: "Resolved pending confirmation",
    });

    const reply = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-reopen", "msg-2", {
        subject: "Re: Printer issue",
      }),
    );

    expect(reply.ticket.status).toBe("OPEN");
    await expect(prisma.ticketMessage.count()).resolves.toBe(2);
    await expect(
      prisma.ticketStatusEvent.count({
        where: { ticketId: ticket.id, toStatus: "OPEN" },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);
  });

  it("assigns tickets atomically and hides unassigned tickets from executives", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-assign", "msg-a"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    const otherExecutive = await createUser(prisma, "CS_EXECUTIVE", "1349");

    await expect(
      assignTicket(prisma, {
        ticketId: ticket.id,
        assigneeId: executive.id,
        actor: executive,
      }),
    ).rejects.toThrow(/Admin/);

    const assigned = await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    expect(assigned.assignment?.assigneeId).toBe(executive.id);
    expect(assigned.status).toBe("OPEN");

    await expect(
      listTicketsForUser(prisma, executive),
    ).resolves.toHaveLength(1);
    await expect(
      listTicketsForUser(prisma, otherExecutive),
    ).resolves.toHaveLength(0);
    await expect(listTicketsForUser(prisma, admin)).resolves.toHaveLength(1);
    await expect(
      prisma.auditLog.findFirst({
        where: { action: "TICKET_ASSIGNED", actorId: admin.id },
      }),
    ).resolves.toMatchObject({ targetId: executive.id });
  });

  it("records an agent reply and first-response timestamp together", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-reply", "msg-in"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });

    const updated = await recordAgentReply(prisma, {
      ticketId: ticket.id,
      actor: executive,
      gmailMessageId: "msg-out",
      fromAddress: "support@pixofix.test",
      toAddresses: ["customer@example.com"],
      subject: "Re: Printer issue",
      textBody: "We are looking into this.",
      sentAt: new Date("2026-08-16T00:10:00.000Z"),
    });

    expect(updated.status).toBe("IN_PROGRESS");
    expect(updated.firstRespondedAt?.toISOString()).toBe(
      "2026-08-16T00:10:00.000Z",
    );
  });
});

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
}

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId = role === "ADMIN" ? "2061" : "1348",
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: role === "ADMIN" ? "Admin User" : `Executive ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}

function inbound(
  mailboxId: string,
  threadId: string,
  messageId: string,
  extra: Partial<{ subject: string }> = {},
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
    textBody: "The printer is offline.",
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
