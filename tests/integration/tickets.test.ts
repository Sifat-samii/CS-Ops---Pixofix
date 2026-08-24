import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  addInternalNote,
  applyAiTriage,
  assignTicket,
  changeTicketStatus,
  ingestInboundEmail,
  listRelatedTickets,
  listTicketsForUser,
  recordAgentReply,
  updateTicketTriage,
} from "../../lib/tickets/server/ticket-service";
import { listReplyTemplates } from "../../lib/tickets/server/reply-templates";
import { sendTicketReply } from "../../lib/tickets/server/send-ticket-reply";
import { FakeGmailAdapter } from "../../lib/gmail/fake";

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

  it("creates a new ticket for every new Gmail thread even when its subject names an existing ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "original-thread", "original-message"),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "new-thread", "new-message", {
        subject: `Re: [#${first.ticket.number}] Printer issue`,
      }),
    );

    expect(second.ticket.id).not.toBe(first.ticket.id);
    expect(second.ticket.gmailThreadId).toBe("new-thread");
    await expect(prisma.ticket.count()).resolves.toBe(2);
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

    await markExecutiveBusy(prisma, executive.id);
    const assigned = await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    expect(assigned.assignment?.assigneeId).toBe(executive.id);
    expect(assigned.status).toBe("OPEN");

    expect((await listTicketsForUser(prisma, executive)).rows).toHaveLength(1);
    await expect(
      listTicketsForUser(prisma, otherExecutive),
    ).resolves.toMatchObject({ rows: [] });
    await expect(listTicketsForUser(prisma, admin)).resolves.toMatchObject({
      rows: [{ id: ticket.id }],
    });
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
    await markExecutiveBusy(prisma, executive.id);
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

  it("does not call Gmail when an executive submits another person's ticket id", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-protected-reply", "message-in"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const owner = await createUser(prisma, "CS_EXECUTIVE");
    const intruder = await createUser(prisma, "CS_EXECUTIVE", "1349");
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    const gmail = new FakeGmailAdapter();
    let adapterCalls = 0;

    await expect(
      sendTicketReply(prisma, {
        ticketId: ticket.id,
        actor: intruder,
        textBody: "Unauthorized reply",
        getAdapter: () => {
          adapterCalls += 1;
          return gmail;
        },
      }),
    ).rejects.toThrow("Ticket is not assigned to this CS Executive");
    expect(adapterCalls).toBe(0);
    expect(gmail.sent).toHaveLength(0);
  });

  it("classifies a Dropbox share as a new external-link order with a file link", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-dropbox", "m-dropbox", {
        subject: "Files for YETI",
        textBody: "Please use https://www.dropbox.com/s/abc/files",
      }),
    );

    expect(ticket).toMatchObject({
      category: "NEW_ORDER",
      intakeChannel: "EXTERNAL_LINK",
      actionable: true,
      status: "NEW",
    });
    const links = await prisma.ticketFileLink.findMany({
      where: { ticketId: ticket.id },
    });
    expect(links).toHaveLength(1);
    expect(links[0]?.provider).toBe("DROPBOX");
  });

  it("auto-closes non-actionable OOO mail", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ooo", "m-ooo", {
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }),
    );

    expect(ticket.status).toBe("CLOSED");
    expect(ticket.actionable).toBe(false);
    expect(ticket.category).toBe("OOO_BOUNCE");
  });

  it("classifies portal mailbox mail as a new portal order", async () => {
    const mailbox = await createMailbox(prisma, "orderdata@pixofix.test");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-portal", "m-portal", {
        subject: "New order 25033",
        textBody: "Order: 25033",
      }),
    );

    expect(ticket).toMatchObject({
      category: "NEW_ORDER",
      intakeChannel: "PORTAL",
      actionable: true,
      projectReference: "25033",
    });
  });

  it("does not reopen a resolved ticket for a viewed-file receipt", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-viewed", "m-viewed-1"),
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
      reason: "Resolved",
    });

    const followUp = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-viewed", "m-viewed-2", {
        fromAddress: "noreply@dropbox.com",
        customerEmail: "noreply@dropbox.com",
        subject: "Ada viewed your file",
        textBody: "viewed your file",
      }),
    );

    expect(followUp.ticket.status).toBe("RESOLVED");
  });

  it("reopens a resolved ticket when the customer asks for a revision", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-revise", "m-revise-1"),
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
      reason: "Resolved",
    });

    const followUp = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-revise", "m-revise-2", {
        subject: "please revise shot 3",
        textBody: "please revise shot 3",
      }),
    );

    expect(followUp.ticket.status).toBe("OPEN");
  });

  it("lets Admin list unassigned tickets and ignores that view for executives", async () => {
    const mailbox = await createMailbox(prisma);
    const unassigned = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-unassigned", "m-unassigned"),
    );
    const assigned = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-assigned", "m-assigned", {
        subject: "Assigned later",
      }),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: assigned.ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });

    const adminUnassigned = await listTicketsForUser(prisma, admin, {
      view: "unassigned",
    });
    expect(adminUnassigned.rows.map((row) => row.id)).toEqual([
      unassigned.ticket.id,
    ]);

    const executiveUnassigned = await listTicketsForUser(prisma, executive, {
      view: "unassigned",
    });
    expect(executiveUnassigned.rows.map((row) => row.id)).toEqual([
      unassigned.ticket.id,
    ]);
  });

  it("excludes noise from the default Work list", async () => {
    const mailbox = await createMailbox(prisma);
    const work = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-work", "m-work"),
    );
    await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-noise", "m-noise", {
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }),
    );
    const admin = await createUser(prisma, "ADMIN");

    const workList = await listTicketsForUser(prisma, admin);
    expect(workList.rows.map((row) => row.id)).toEqual([work.ticket.id]);

    const noiseList = await listTicketsForUser(prisma, admin, {
      actionable: false,
    });
    expect(noiseList.rows).toHaveLength(1);
    expect(noiseList.rows[0]?.actionable).toBe(false);
  });

  it("pages ticket lists at 50 and returns a next cursor", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN");
    for (let index = 0; index < 51; index += 1) {
      await ingestInboundEmail(
        prisma,
        inbound(mailbox.id, `th-page-${index}`, `m-page-${index}`, {
          subject: `Ticket ${index}`,
        }),
      );
    }

    const firstPage = await listTicketsForUser(prisma, admin);
    expect(firstPage.rows).toHaveLength(50);
    expect(firstPage.nextCursor).toEqual(firstPage.rows[49]?.id);

    const secondPage = await listTicketsForUser(prisma, admin, {
      cursor: firstPage.nextCursor ?? undefined,
    });
    expect(secondPage.rows).toHaveLength(1);
    expect(secondPage.nextCursor).toBeNull();
  });

  it("stores an internal note without creating an outbound Gmail message", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-note", "m-note"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });

    await addInternalNote(prisma, {
      ticketId: ticket.id,
      actor: executive,
      body: "  Called the client  ",
    });

    const messages = await prisma.ticketMessage.findMany({
      where: { ticketId: ticket.id },
      orderBy: { sentAt: "asc" },
    });
    expect(messages.map((message) => message.direction)).toEqual([
      "INBOUND",
      "INTERNAL",
    ]);
    expect(messages[1]?.textBody).toBe("Called the client");
    expect(messages[1]?.gmailMessageId.startsWith("internal:")).toBe(true);

    const other = await createUser(prisma, "CS_EXECUTIVE", "1350");
    await expect(
      addInternalNote(prisma, {
        ticketId: ticket.id,
        actor: other,
        body: "Should fail",
      }),
    ).rejects.toThrow(/not assigned/);
  });

  it("seeds four shared reply templates and links related tickets by project ref", async () => {
    const mailbox = await createMailbox(prisma);
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ref-1", "m-ref-1", {
        subject: "YETI pack",
        textBody: "Pixofix Ref: 30554",
      }),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ref-2", "m-ref-2", {
        subject: "YETI follow-up",
        textBody: "Pixofix Ref: 30554",
      }),
    );
    const admin = await createUser(prisma, "ADMIN");
    const templates = await listReplyTemplates(prisma, mailbox.id);
    expect(templates.map((template) => template.title)).toEqual([
      "Files received",
      "Revision in progress",
      "Awaiting approval",
      "Files needed",
    ]);

    const related = await listRelatedTickets(prisma, {
      ticketId: first.ticket.id,
      actor: admin,
    });
    expect(related.map((ticket) => ticket.id)).toEqual([second.ticket.id]);
  });

  it("lets the assignee update triage and forbids another executive", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-triage", "m-triage"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    const other = await createUser(prisma, "CS_EXECUTIVE", "1351");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });

    const updated = await updateTicketTriage(prisma, {
      ticketId: ticket.id,
      actor: executive,
      category: "REVISION",
      projectReference: "30554",
    });
    expect(updated.category).toBe("REVISION");
    expect(updated.projectReference).toBe("30554");

    await expect(
      updateTicketTriage(prisma, {
        ticketId: ticket.id,
        actor: other,
        category: "FEEDBACK",
      }),
    ).rejects.toThrow(/not assigned/);
  });

  it("matches a known Client contact email onto the ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const client = await prisma.client.create({
      data: {
        internalName: "YETI",
        contacts: {
          create: {
            email: "customer@example.com",
            kind: "POC",
          },
        },
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-client", "m-client"),
    );
    expect(ticket.clientId).toBe(client.id);
  });

  it("applyAiTriage updates priority and writes audit log", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-ai-apply", "m-ai-apply"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const insight = await prisma.aiInsight.create({
      data: {
        ticketId: ticket.id,
        model: "test",
        status: "READY",
        category: "Retouching Error",
        priority: "HIGH",
        summary: "Client needs a revision.",
        suggestedReply: "We are reviewing your files.",
      },
    });

    const updated = await applyAiTriage(prisma, {
      ticketId: ticket.id,
      actor: admin,
      insightId: insight.id,
    });

    expect(updated.priority).toBe("HIGH");
    expect(updated.category).toBe("REVISION");
    await expect(
      prisma.auditLog.count({
        where: { action: "AI_TRIAGE_APPLIED" },
      }),
    ).resolves.toBe(1);
  });
});

async function markExecutiveBusy(prisma: PrismaClient, userId: string) {
  await prisma.availabilityInterval.create({
    data: {
      userId,
      workDate: new Date("2026-08-16T00:00:00.000Z"),
      status: "BUSY",
      startedAt: new Date("2026-08-16T00:00:00.000Z"),
    },
  });
}

async function createMailbox(
  prisma: PrismaClient,
  address = "support@pixofix.test",
) {
  return prisma.emailMailbox.create({
    data: {
      address,
      googleUserId: `google-${address}`,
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
  extra: Partial<{
    subject: string;
    textBody: string;
    htmlBody: string;
    fromAddress: string;
    customerEmail: string;
    autoSubmitted: string;
  }> = {},
) {
  const fromAddress = extra.fromAddress ?? "customer@example.com";
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: extra.subject ?? "Printer issue",
    customerEmail: extra.customerEmail ?? fromAddress,
    customerName: "Jordan Blake",
    fromAddress,
    toAddresses: ["support@pixofix.test"],
    textBody: extra.textBody ?? "The printer is offline.",
    htmlBody: extra.htmlBody,
    autoSubmitted: extra.autoSubmitted,
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
