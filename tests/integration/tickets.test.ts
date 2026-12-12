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
  mutateTicketTags,
  recordAgentReply,
  updateTicketTriage,
} from "../../lib/tickets/server/ticket-service";
import { listReplyTemplates } from "../../lib/tickets/server/reply-templates";
import { sendTicketReply } from "../../lib/tickets/server/send-ticket-reply";
import { backfillMailboxTicketSerials } from "../../lib/tickets/server/ticket-number-backfill";
import { ensureSlaPolicies } from "../../lib/tickets/server/sla-policies";
import { FakeGmailAdapter } from "../../lib/gmail/fake";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import { MemoryObjectStore } from "../../lib/storage/memory";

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
    expect(first.ticket.number).toBe("S-1");
    expect(first.ticket.workstream).toBe("CLIENT_SUPPORT");
    expect(second.ticket.workstream).toBe("CLIENT_SUPPORT");
    expect(duplicate.created).toBe(false);
    expect(duplicate.ticket.id).toBe(first.ticket.id);
    expect(second.ticket.number).toBe("S-2");
    await expect(prisma.ticket.count()).resolves.toBe(2);
    await expect(prisma.ticketMessage.count()).resolves.toBe(2);
  });

  it("issues independent S and D serials per mailbox purpose", async () => {
    const support = await createMailbox(prisma);
    const datadesh = await createMailbox(prisma, "cs.datadesh@gmail.com");
    const portalAlias = await createMailbox(prisma, "orderdata@pixofix.test");

    const firstSupport = await ingestInboundEmail(
      prisma,
      inbound(support.id, "s-thread-1", "s-msg-1"),
    );
    const firstDatadesh = await ingestInboundEmail(
      prisma,
      inbound(datadesh.id, "d-thread-1", "d-msg-1"),
    );
    const secondSupport = await ingestInboundEmail(
      prisma,
      inbound(support.id, "s-thread-2", "s-msg-2", { subject: "Second support" }),
    );
    const secondPortal = await ingestInboundEmail(
      prisma,
      inbound(portalAlias.id, "d-thread-2", "d-msg-2", {
        subject: "Second portal",
      }),
    );

    expect(firstSupport.ticket.number.startsWith("S-")).toBe(true);
    expect(firstDatadesh.ticket.number.startsWith("D-")).toBe(true);
    expect(secondSupport.ticket.number).toBe(
      nextSerial(firstSupport.ticket.number),
    );
    expect(secondPortal.ticket.number).toBe(
      nextSerial(firstDatadesh.ticket.number),
    );
    expect(firstSupport.ticket.number).not.toBe(firstDatadesh.ticket.number);
    expect(firstSupport.ticket.workstream).toBe("CLIENT_SUPPORT");
    expect(firstDatadesh.ticket.workstream).toBe("ORDER_DESK");
    expect(secondPortal.ticket.workstream).toBe("ORDER_DESK");
  });

  it("rewrites leftover PXC numbers onto S and D counters by mailbox", async () => {
    const support = await createMailbox(prisma);
    const portal = await createMailbox(prisma, "cs.datadesh@gmail.com");
    await ensureSlaPolicies(prisma);
    const policy = await prisma.slaPolicy.findUniqueOrThrow({
      where: { priority: "MEDIUM" },
    });
    const due = new Date("2026-08-16T08:00:00.000Z");
    const olderSupport = await prisma.ticket.create({
      data: {
        number: "PXC-000009",
        mailboxId: support.id,
        gmailThreadId: "th-pxc-older",
        subject: "Older support",
        customerEmail: "ada@example.com",
        status: "OPEN",
        slaPolicyId: policy.id,
        firstResponseDueAt: due,
        resolutionDueAt: due,
        createdAt: new Date("2026-08-16T00:00:00.000Z"),
      },
    });
    const portalTicket = await prisma.ticket.create({
      data: {
        number: "PXC-000010",
        mailboxId: portal.id,
        gmailThreadId: "th-pxc-portal",
        subject: "Portal leftover",
        customerEmail: "order@example.com",
        status: "OPEN",
        slaPolicyId: policy.id,
        firstResponseDueAt: due,
        resolutionDueAt: due,
        createdAt: new Date("2026-08-16T01:00:00.000Z"),
      },
    });
    const newerSupport = await prisma.ticket.create({
      data: {
        number: "PXC-000011",
        mailboxId: support.id,
        gmailThreadId: "th-pxc-newer",
        subject: "Newer support",
        customerEmail: "ben@example.com",
        status: "OPEN",
        slaPolicyId: policy.id,
        firstResponseDueAt: due,
        resolutionDueAt: due,
        createdAt: new Date("2026-08-16T02:00:00.000Z"),
      },
    });

    await backfillMailboxTicketSerials(prisma);

    await expect(
      prisma.ticket.findUniqueOrThrow({ where: { id: olderSupport.id } }),
    ).resolves.toMatchObject({
      number: "S-1",
      workstream: "CLIENT_SUPPORT",
    });
    await expect(
      prisma.ticket.findUniqueOrThrow({ where: { id: portalTicket.id } }),
    ).resolves.toMatchObject({
      number: "D-1",
      workstream: "ORDER_DESK",
    });
    await expect(
      prisma.ticket.findUniqueOrThrow({ where: { id: newerSupport.id } }),
    ).resolves.toMatchObject({
      number: "S-2",
      workstream: "CLIENT_SUPPORT",
    });

    const nextSupport = await ingestInboundEmail(
      prisma,
      inbound(support.id, "th-after-backfill", "m-after-backfill"),
    );
    expect(nextSupport.ticket.number).toBe("S-3");
    expect(nextSupport.ticket.workstream).toBe("CLIENT_SUPPORT");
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

    expect(updated.status).toBe("OPEN");
    expect(updated.firstRespondedAt?.toISOString()).toBe(
      "2026-08-16T00:10:00.000Z",
    );
  });

  it("applies submit-as status instead of leaving Open after a reply", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-submit-as", "msg-in-submit-as"),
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
      gmailMessageId: "msg-out-submit-as",
      fromAddress: "support@pixofix.test",
      toAddresses: ["customer@example.com"],
      subject: "Re: Printer issue",
      textBody: "Waiting on files from you.",
      sentAt: new Date("2026-08-16T00:12:00.000Z"),
      afterStatus: "PENDING_CUSTOMER",
    });

    expect(updated.status).toBe("PENDING_CUSTOMER");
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

  it("scans outbound files before Gmail and refuses infected attachments", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-infected-attach", "msg-in-infected"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    const gmail = new FakeGmailAdapter();

    await expect(
      sendTicketReply(prisma, {
        ticketId: ticket.id,
        actor: executive,
        textBody: "See attached.",
        attachments: [
          {
            fileName: "payload.txt",
            mimeType: "text/plain",
            body: Buffer.from("eicar"),
          },
        ],
        getAdapter: () => gmail,
        getScanner: () => new MemoryAntivirus("INFECTED"),
        getStore: () => new MemoryObjectStore(),
      }),
    ).rejects.toThrow(/virus scan/);
    expect(gmail.sent).toHaveLength(0);
  });

  it("sends generated HTML and stores a clean outbound attachment on the ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-html-attach", "msg-in-html"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    const gmail = new FakeGmailAdapter();

    await sendTicketReply(prisma, {
      ticketId: ticket.id,
      actor: executive,
      textBody: "*Received.*",
      attachments: [
        {
          fileName: "proof.pdf",
          mimeType: "application/pdf",
          body: Buffer.from("%PDF-1.4"),
        },
      ],
      getAdapter: () => gmail,
      getScanner: () => new MemoryAntivirus("CLEAN"),
      getStore: () => new MemoryObjectStore(),
      isOutboundEnabled: () => true,
    });

    expect(gmail.sent[0]?.htmlBody).toContain("<p><strong>Received.</strong></p>");
    expect(gmail.sent[0]?.htmlBody).toContain("Executive 1348");
    expect(gmail.sent[0]?.htmlBody).toContain("CS Executive");
    expect(gmail.sent[0]?.textBody).toContain("*Received.*");
    expect(gmail.sent[0]?.textBody).toContain("Executive 1348");
    expect(gmail.sent[0]?.attachments).toHaveLength(1);
    const stored = await prisma.attachment.findMany({
      where: { ticketId: ticket.id, fileName: "proof.pdf" },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.scanStatus).toBe("CLEAN");
  });

  it("sends Conversation CC and stores it on the outbound message", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-cc-reply", "msg-in-cc", {
        textBody: "Please help.",
      }),
    );
    const admin = await createUser(prisma, "ADMIN", "2068");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1358");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    const gmail = new FakeGmailAdapter();

    await sendTicketReply(prisma, {
      ticketId: ticket.id,
      actor: executive,
      textBody: "We will review.",
      ccAddresses: ["production@pixofix.test"],
      getAdapter: () => gmail,
      isOutboundEnabled: () => true,
    });

    expect(gmail.sent[0]?.cc).toEqual(["production@pixofix.test"]);
    const stored = await prisma.ticketMessage.findFirst({
      where: { ticketId: ticket.id, direction: "OUTBOUND" },
    });
    expect(stored?.ccAddresses).toEqual(["production@pixofix.test"]);
    expect(stored?.delivery).toBe("SENT");
  });

  it("holds the reply in the thread and never builds a Gmail adapter while outbound email is off", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-held-reply", "msg-in-held"),
    );
    const admin = await createUser(prisma, "ADMIN", "2070");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1360");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    let adapterCalls = 0;

    const result = await sendTicketReply(prisma, {
      ticketId: ticket.id,
      actor: executive,
      textBody: "We are on it.",
      getAdapter: () => {
        adapterCalls += 1;
        return new FakeGmailAdapter();
      },
    });

    expect(adapterCalls).toBe(0);
    expect(result.delivery).toBe("HELD");
    const stored = await prisma.ticketMessage.findFirst({
      where: { ticketId: ticket.id, direction: "OUTBOUND" },
    });
    expect(stored?.delivery).toBe("HELD");
    expect(stored?.gmailMessageId).toMatch(/^held-/);
  });

  it("stores Conversation CC from inbound mail", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-cc-in", "msg-in-cc-store", {
        textBody: "Please help.",
        ccAddresses: ["studio@client.com"],
      }),
    );
    const stored = await prisma.ticketMessage.findFirst({
      where: { ticketId: ticket.id, direction: "INBOUND" },
    });
    expect(stored?.ccAddresses).toEqual(["studio@client.com"]);
  });

  it("rejects an empty typed reply even when a signature would be attached", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-empty-reply", "msg-in-empty"),
    );
    const admin = await createUser(prisma, "ADMIN", "2069");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1359");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    const gmail = new FakeGmailAdapter();

    await expect(
      sendTicketReply(prisma, {
        ticketId: ticket.id,
        actor: executive,
        textBody: "   ",
        getAdapter: () => gmail,
      }),
    ).rejects.toThrow(/empty/);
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

  it("auto-closes unmatched monday.com notifications as noise", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-monday", "m-monday", {
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
      }),
    );

    expect(ticket.actionable).toBe(false);
    expect(ticket.status).toBe("CLOSED");
    expect(ticket.category).toBe("SYSTEM_NOTIFICATION");
  });

  it("keeps monday.com mail as work when the sender is a registered client", async () => {
    const mailbox = await createMailbox(prisma);
    const client = await prisma.client.create({
      data: {
        internalName: "Yeti",
        contacts: {
          create: {
            email: "notifications@monday.com",
            kind: "POC",
          },
        },
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-monday-client", "m-monday-client", {
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
      }),
    );

    expect(ticket.actionable).toBe(true);
    expect(ticket.status).toBe("NEW");
    expect(ticket.clientId).toBe(client.id);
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
      workstream: "ORDER_DESK",
    });
    expect(ticket.number.startsWith("D-")).toBe(true);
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

  it("mutates tags idempotently and enforces assignee-only access for executives", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-tags", "m-tags"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const owner = await createUser(prisma, "CS_EXECUTIVE");
    const other = await createUser(prisma, "CS_EXECUTIVE", "1352");
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });

    const first = await mutateTicketTags(prisma, {
      ticketId: ticket.id,
      actor: owner,
      add: [" VIP ", "vip", "follow-up"],
      reason: "bulk from tickets view",
    });
    expect(first.tags).toEqual(["vip", "follow-up"]);
    const firstAuditCount = await prisma.auditLog.count({
      where: {
        action: "TICKET_TAGS_UPDATED",
        details: { path: ["ticketId"], equals: ticket.id },
      },
    });
    expect(firstAuditCount).toBe(1);

    const unchanged = await mutateTicketTags(prisma, {
      ticketId: ticket.id,
      actor: owner,
      add: ["vip"],
      remove: ["missing"],
      reason: "retry",
    });
    expect(unchanged.tags).toEqual(["vip", "follow-up"]);
    const unchangedAuditCount = await prisma.auditLog.count({
      where: {
        action: "TICKET_TAGS_UPDATED",
        details: { path: ["ticketId"], equals: ticket.id },
      },
    });
    expect(unchangedAuditCount).toBe(1);

    const removeMissing = await mutateTicketTags(prisma, {
      ticketId: ticket.id,
      actor: owner,
      remove: ["still-missing"],
      reason: "still no-op",
    });
    expect(removeMissing.tags).toEqual(["vip", "follow-up"]);
    const removeMissingAuditCount = await prisma.auditLog.count({
      where: {
        action: "TICKET_TAGS_UPDATED",
        details: { path: ["ticketId"], equals: ticket.id },
      },
    });
    expect(removeMissingAuditCount).toBe(1);

    const removed = await mutateTicketTags(prisma, {
      ticketId: ticket.id,
      actor: owner,
      remove: ["VIP"],
      reason: "cleanup",
    });
    expect(removed.tags).toEqual(["follow-up"]);
    const removedAuditCount = await prisma.auditLog.count({
      where: {
        action: "TICKET_TAGS_UPDATED",
        details: { path: ["ticketId"], equals: ticket.id },
      },
    });
    expect(removedAuditCount).toBe(2);

    await expect(
      mutateTicketTags(prisma, {
        ticketId: ticket.id,
        actor: other,
        add: ["intruder"],
        reason: "unauthorized",
      }),
    ).rejects.toThrow(/not assigned/);

    await expect(
      mutateTicketTags(prisma, {
        ticketId: ticket.id,
        actor: admin,
        add: Array.from({ length: 21 }, (_, index) => `tag-${index + 1}`),
        reason: "overflow",
      }),
    ).rejects.toThrow("Use no more than 20 tags.");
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

  it("does not match INTERNAL staff contacts onto the ticket", async () => {
    const mailbox = await createMailbox(prisma);
    await prisma.client.create({
      data: {
        internalName: "BG",
        contacts: {
          create: {
            email: "danielle@pixofix.com",
            kind: "INTERNAL",
          },
        },
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      ...inbound(mailbox.id, "th-internal", "m-internal"),
      fromAddress: "danielle@pixofix.com",
      customerEmail: "danielle@pixofix.com",
    });
    expect(ticket.clientId).toBeNull();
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
    ccAddresses: string[];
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
    ccAddresses: extra.ccAddresses,
    textBody: extra.textBody ?? "The printer is offline.",
    htmlBody: extra.htmlBody,
    autoSubmitted: extra.autoSubmitted,
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}

function nextSerial(number: string) {
  const match = /^(S|D)-(\d+)$/.exec(number);
  if (!match) {
    throw new Error(`Unexpected ticket number ${number}`);
  }
  return `${match[1]}-${Number(match[2]) + 1}`;
}
