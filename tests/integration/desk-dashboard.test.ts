import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ASSIGNMENT_ERRORS } from "../../lib/tickets/domain/assignment";
import { CLIENT_SUPPORT_WORKSTREAM } from "../../lib/tickets/domain/workstream";
import {
  createTicketAssignment,
  drainQueue,
} from "../../lib/tickets/server/assignment-service";
import {
  loadDeskDashboard,
  loadDeskPlay,
} from "../../lib/tickets/server/dashboard";
import {
  ingestInboundEmail,
  listTicketsForUser,
  releaseTicket,
  takeTicket,
} from "../../lib/tickets/server/ticket-service";

const now = new Date("2026-08-26T10:00:00.000Z");

describe("Support Desk dashboard", () => {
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

  it("lets an Admin take a queued ticket without a presence record", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "admin-take", "m-1"),
    );

    const result = await takeTicket(prisma, { ticketId: ticket.id, actor: admin });

    expect(result.assignment).toMatchObject({
      assigneeId: admin.id,
      source: "SELF",
    });
    expect(result.status).toBe("OPEN");
  });

  it("refuses to route a ticket to an Admin through Admin-directed assignment", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const other = await createUser(prisma, "ADMIN", "2062");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "admin-assign", "m-2"),
    );

    await expect(
      prisma.$transaction((transaction) =>
        createTicketAssignment(transaction, {
          ticketId: ticket.id,
          assigneeId: other.id,
          actorId: admin.id,
          source: "ADMIN",
        }),
      ),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.NOT_EXECUTIVE);
  });

  it("rejects a self-assignment that targets somebody else", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "self-other", "m-3"),
    );
    await expect(
      prisma.$transaction((transaction) =>
        createTicketAssignment(transaction, {
          ticketId: ticket.id,
          assigneeId: executive.id,
          actorId: admin.id,
          source: "SELF",
        }),
      ),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.SELF_ONLY);
  });

  it("keeps round robin off Admins even when an Admin is Online", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    await prisma.availabilityInterval.create({
      data: {
        userId: admin.id,
        workDate: new Date("2026-08-26T00:00:00.000Z"),
        status: "ONLINE",
        startedAt: now,
      },
    });
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "drain", "m-4"),
    );

    await drainQueue(prisma);

    await expect(
      prisma.ticketAssignment.findUnique({ where: { ticketId: ticket.id } }),
    ).resolves.toBeNull();
  });

  it("returns a taken ticket to the queue on release", async () => {
    const mailbox = await createMailbox(prisma);
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "release", "m-5"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: executive });

    await releaseTicket(prisma, {
      ticketId: ticket.id,
      actor: executive,
      reason: "Needs a specialist on the next shift.",
    });

    await expect(
      prisma.ticketAssignment.findUnique({ where: { ticketId: ticket.id } }),
    ).resolves.toBeNull();
    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_RELEASED" },
    });
    expect(audit).not.toBeNull();
  });

  it("stops an executive from releasing work owned by somebody else", async () => {
    const mailbox = await createMailbox(prisma);
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const other = await createUser(prisma, "CS_EXECUTIVE", "1511");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "release-guard", "m-6"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: owner });

    await expect(
      releaseTicket(prisma, { ticketId: ticket.id, actor: other }),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.NOT_RELEASABLE);
  });

  it("lets an Admin pull work back and notifies the previous owner", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "admin-release", "m-7"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: executive });

    await releaseTicket(prisma, { ticketId: ticket.id, actor: admin });

    await expect(
      prisma.ticketAssignment.findUnique({ where: { ticketId: ticket.id } }),
    ).resolves.toBeNull();
    const notification = await prisma.notification.findFirst({
      where: { userId: executive.id, title: "Ticket returned to the queue" },
    });
    expect(notification).not.toBeNull();
  });

  it("shows an Admin their own tickets under the Mine view", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const mine = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "mine", "m-8"),
    );
    const theirs = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "theirs", "m-9"),
    );
    await takeTicket(prisma, { ticketId: mine.ticket.id, actor: admin });
    await takeTicket(prisma, { ticketId: theirs.ticket.id, actor: executive });

    const listed = await listTicketsForUser(prisma, admin, { view: "mine" });

    expect(listed.rows.map((row) => row.id)).toEqual([mine.ticket.id]);
  });

  it("keeps order-desk tickets out of the client dashboard", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const client = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "client-mail", "m-10"),
    );
    const order = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "order-mail", "m-11"),
    );
    await prisma.ticket.update({
      where: { id: order.ticket.id },
      data: { workstream: "ORDER_DESK" },
    });

    const listed = await listTicketsForUser(prisma, admin, {
      workstream: CLIENT_SUPPORT_WORKSTREAM,
    });
    const dashboard = await loadDeskDashboard(
      prisma,
      admin,
      { workstream: CLIENT_SUPPORT_WORKSTREAM, view: "all" },
      { now },
    );

    expect(listed.rows.map((row) => row.id)).toEqual([client.ticket.id]);
    expect(dashboard.counters.open).toBe(1);
    expect(dashboard.summary.unassigned).toBe(1);
  });

  it("reports counters, summary chips and the updates feed for the scope", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const open = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "counter-open", "m-12"),
    );
    const pending = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "counter-pending", "m-13"),
    );
    const solved = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "counter-solved", "m-14"),
    );
    await prisma.ticket.update({
      where: { id: pending.ticket.id },
      data: { status: "PENDING_CUSTOMER" },
    });
    await prisma.ticket.update({
      where: { id: solved.ticket.id },
      data: { status: "RESOLVED", firstRespondedAt: now, resolvedAt: now },
    });
    await takeTicket(prisma, { ticketId: open.ticket.id, actor: admin });

    const dashboard = await loadDeskDashboard(
      prisma,
      admin,
      { workstream: CLIENT_SUPPORT_WORKSTREAM, view: "all" },
      { now },
    );

    expect(dashboard.counters).toEqual({ open: 1, pending: 1, solved: 1 });
    expect(dashboard.summary.unassigned).toBe(1);
    expect(dashboard.summary.needsFirstResponse).toBe(2);
    expect(dashboard.updates[0]).toMatchObject({
      title: "Ticket assigned to you",
      ticketId: open.ticket.id,
      ticketNumber: open.ticket.number,
    });
  });

  it("flags a breached first response in the summary", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    await ingestInboundEmail(
      prisma,
      // Sent well before `now`, so the HIGH first-response window has elapsed.
      inbound(mailbox.id, "breach", "m-15"),
    );

    const dashboard = await loadDeskDashboard(
      prisma,
      admin,
      { workstream: CLIENT_SUPPORT_WORKSTREAM, view: "all" },
      { now },
    );

    expect(dashboard.summary.slaBreached).toBe(1);
  });

  it("includes order-desk tickets in loadDeskPlay Claim", async () => {
    const mailbox = await createMailbox(prisma);
    const portalMailbox = await createMailbox(prisma, "orderdata@pixofix.test");
    const admin = await createUser(prisma, "ADMIN", "2061");
    const client = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "play-client", "m-16"),
    );
    const order = await ingestInboundEmail(
      prisma,
      inbound(portalMailbox.id, "play-order", "m-17"),
    );

    const play = await loadDeskPlay(prisma, admin, { now });

    expect(play.claimItems.map((row) => row.id).sort()).toEqual(
      [client.ticket.id, order.ticket.id].sort(),
    );
    expect(play.claimTotal).toBe(2);
    expect(play.claimClientTotal).toBe(1);
    expect(play.claimPortalTotal).toBe(1);
    expect(
      play.claimItems.find((row) => row.id === order.ticket.id)?.mailboxAddress,
    ).toBe("orderdata@pixofix.test");
    expect(play.floor).not.toBeNull();
  });

  it("scopes live Play to the actor and returns Claim as unassigned", async () => {
    const mailbox = await createMailbox(prisma);
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const other = await createUser(prisma, "CS_EXECUTIVE", "1511");
    const mine = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "play-mine", "m-18"),
    );
    const queued = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "play-claim", "m-19"),
    );
    const theirs = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "play-theirs", "m-20"),
    );
    await takeTicket(prisma, { ticketId: mine.ticket.id, actor: executive });
    await takeTicket(prisma, { ticketId: theirs.ticket.id, actor: other });

    const play = await loadDeskPlay(prisma, executive, { now });

    expect(play.liveItems.map((row) => row.id)).toEqual([mine.ticket.id]);
    expect(play.liveTotal).toBe(1);
    expect(play.claimItems.map((row) => row.id)).toEqual([queued.ticket.id]);
    expect(play.claimTotal).toBe(1);
    expect(play.floor).toBeNull();
  });

  it("surfaces today's executive releases on the Admin floor", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "play-release", "m-21"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: executive });
    await releaseTicket(prisma, {
      ticketId: ticket.id,
      actor: executive,
      reason: "Needs a specialist on the next shift.",
    });

    const play = await loadDeskPlay(prisma, admin, { now });

    expect(play.floor?.recentReleases).toEqual([
      expect.objectContaining({
        ticketId: ticket.id,
        ticketNumber: ticket.number,
        reason: "Needs a specialist on the next shift.",
        releasedByName: executive.name,
      }),
    ]);
  });

  it("lists every active CS executive on the Admin floor, including Offline", async () => {
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const disabled = await createUser(prisma, "CS_EXECUTIVE", "1512", "DISABLED");
    const pending = await createUser(
      prisma,
      "CS_EXECUTIVE",
      "1513",
      "PENDING_ACTIVATION",
    );

    const play = await loadDeskPlay(prisma, admin, { now });

    expect(play.floor?.people).toEqual([
      expect.objectContaining({
        userId: executive.id,
        name: executive.name,
        liveCount: 0,
        presence: "OFFLINE",
      }),
    ]);
    expect(play.floor?.people.map((person) => person.userId)).not.toContain(
      admin.id,
    );
    expect(play.floor?.people.map((person) => person.userId)).not.toContain(
      disabled.id,
    );
    expect(play.floor?.people.map((person) => person.userId)).not.toContain(
      pending.id,
    );
    expect(play.floor?.presence).toEqual([
      { state: "OFFLINE", label: "Offline", count: 1 },
    ]);
  });
});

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
  employeeId: string,
  accountStatus: "ACTIVE" | "DISABLED" | "PENDING_ACTIVATION" = "ACTIVE",
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `User ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus,
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: "Help needed",
    customerEmail: "customer@example.com",
    customerName: "Jordan Blake",
    fromAddress: "customer@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "Please assist.",
    sentAt: new Date("2026-08-25T10:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
