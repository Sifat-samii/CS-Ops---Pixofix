import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  addInternalNote,
  addTicketFollower,
  assignTicket,
  changeTicketStatus,
  getTicketForUser,
  ingestInboundEmail,
  listCustomerTicketHistory,
  listTicketsForUser,
  recordAgentReply,
  removeTicketFollower,
  takeTicket,
} from "../../lib/tickets/server/ticket-service";
import { listTicketViews, listTicketsForView } from "../../lib/tickets/server/view-service";
import { sendTicketReply } from "../../lib/tickets/server/send-ticket-reply";
import { FakeGmailAdapter } from "../../lib/gmail/fake";

describe("ticket followers", () => {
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

  it("lets an Admin add an executive follower who can open and note but not reply or take", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "follow-thread", "follow-msg"),
    );
    const admin = await createUser(prisma, "ADMIN", "2061");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const follower = await createUser(prisma, "CS_EXECUTIVE", "1349");
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });

    await addTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: follower.id,
      actor: admin,
    });

    const opened = await getTicketForUser(prisma, ticket.id, follower);
    expect(opened.id).toBe(ticket.id);

    const noted = await addInternalNote(prisma, {
      ticketId: ticket.id,
      actor: follower,
      body: "Watching this for the next shift.",
    });
    expect(noted.messageId).toBeTruthy();

    await expect(
      recordAgentReply(prisma, {
        ticketId: ticket.id,
        actor: follower,
        gmailMessageId: "follow-out",
        fromAddress: "support@pixofix.test",
        toAddresses: ["customer@example.com"],
        subject: "Re: Printer issue",
        textBody: "Unauthorized public reply",
        sentAt: new Date("2026-08-16T00:10:00.000Z"),
      }),
    ).rejects.toThrow("Ticket is not assigned to this CS Executive");

    const gmail = new FakeGmailAdapter();
    let adapterCalls = 0;
    await expect(
      sendTicketReply(prisma, {
        ticketId: ticket.id,
        actor: follower,
        textBody: "Should never send",
        getAdapter: () => {
          adapterCalls += 1;
          return gmail;
        },
      }),
    ).rejects.toThrow("Ticket is not assigned to this CS Executive");
    expect(adapterCalls).toBe(0);
    expect(gmail.sent).toHaveLength(0);

    await expect(
      changeTicketStatus(prisma, {
        ticketId: ticket.id,
        toStatus: "PENDING_CUSTOMER",
        actor: follower,
        reason: "Follower cannot change status",
      }),
    ).rejects.toThrow("Ticket is not assigned to this CS Executive");
  });

  it("blocks a follower-only executive from taking an unassigned ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "follow-take", "follow-take-msg"),
    );
    const admin = await createUser(prisma, "ADMIN", "2061");
    const follower = await createUser(prisma, "CS_EXECUTIVE", "1348");
    await addTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: follower.id,
      actor: admin,
    });

    await expect(
      takeTicket(prisma, { ticketId: ticket.id, actor: follower }),
    ).rejects.toThrow("Followers cannot take this ticket");
  });

  it("lists followed tickets in the Following view without mixing in assigned work", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const follower = await createUser(prisma, "CS_EXECUTIVE", "1349");
    const followed = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "followed", "followed-msg", { subject: "Followed ticket" }),
    );
    const assigned = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "assigned", "assigned-msg", { subject: "Assigned ticket" }),
    );
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: followed.ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    await takeTicket(prisma, { ticketId: assigned.ticket.id, actor: follower });
    await addTicketFollower(prisma, {
      ticketId: followed.ticket.id,
      userId: follower.id,
      actor: admin,
    });

    const views = await listTicketViews(prisma, { actor: follower });
    expect(views.map((view) => view.slug)).toContain("following");
    expect(views.map((view) => view.slug)).not.toContain("all-open");

    const following = await listTicketsForView(prisma, {
      actor: follower,
      slug: "following",
    });
    expect(following.rows.map((row) => row.id)).toEqual([followed.ticket.id]);

    const mine = await listTicketsForUser(prisma, follower);
    expect(mine.rows.map((row) => row.id)).toEqual([assigned.ticket.id]);
  });

  it("includes followed tickets in customer history for executives", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const follower = await createUser(prisma, "CS_EXECUTIVE", "1349");
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-1", "hist-m1", { subject: "First" }),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-2", "hist-m2", { subject: "Second" }),
    );
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: first.ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    await assignTicket(prisma, {
      ticketId: second.ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    await addTicketFollower(prisma, {
      ticketId: first.ticket.id,
      userId: follower.id,
      actor: admin,
    });

    const history = await listCustomerTicketHistory(prisma, {
      actor: follower,
      customerEmail: "customer@example.com",
      excludeTicketId: second.ticket.id,
    });
    expect(history.map((row) => row.id)).toEqual([first.ticket.id]);
  });

  it("includes the current ticket in customer history when not excluded", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-cur-1", "hist-cur-m1", { subject: "First" }),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-cur-2", "hist-cur-m2", { subject: "Second" }),
    );

    const history = await listCustomerTicketHistory(prisma, {
      actor: admin,
      customerEmail: "customer@example.com",
    });
    expect(history.map((row) => row.id).sort()).toEqual(
      [first.ticket.id, second.ticket.id].sort(),
    );
  });

  it("returns the first inbound body on each history row", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const created = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-body", "hist-body-m", {
        subject: "Gift card",
        textBody: "The gift card is expiring.\n\n-----Original Message-----\nFrom: Ada",
      }),
    );

    const history = await listCustomerTicketHistory(prisma, {
      actor: admin,
      customerEmail: "customer@example.com",
    });
    expect(history).toHaveLength(1);
    expect(history[0]?.id).toBe(created.ticket.id);
    expect(history[0]?.messages[0]?.textBody).toBe(
      "The gift card is expiring.\n\n-----Original Message-----\nFrom: Ada",
    );
  });

  it("returns more than ten matching tickets by default", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    for (let index = 0; index < 11; index += 1) {
      await ingestInboundEmail(
        prisma,
        inbound(mailbox.id, `hist-many-${index}`, `hist-many-m-${index}`, {
          subject: `Ticket ${index}`,
        }),
      );
    }

    const history = await listCustomerTicketHistory(prisma, {
      actor: admin,
      customerEmail: "customer@example.com",
    });
    expect(history).toHaveLength(11);
  });

  it("does not list another customer's tickets for an assigned executive", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const mine = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-scope-a", "hist-scope-a-m", {
        customerEmail: "ada@example.com",
      }),
    );
    const other = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "hist-scope-b", "hist-scope-b-m", {
        customerEmail: "bea@example.com",
      }),
    );
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: mine.ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    await assignTicket(prisma, {
      ticketId: other.ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });

    const history = await listCustomerTicketHistory(prisma, {
      actor: owner,
      customerEmail: "ada@example.com",
    });
    expect(history.map((row) => row.id)).toEqual([mine.ticket.id]);
  });

  it("lets Admin remove a follower and then hides the ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "unfollow", "unfollow-msg"),
    );
    const admin = await createUser(prisma, "ADMIN", "2061");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const follower = await createUser(prisma, "CS_EXECUTIVE", "1349");
    await markExecutiveBusy(prisma, owner.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: owner.id,
      actor: admin,
    });
    await addTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: follower.id,
      actor: admin,
    });
    await removeTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: follower.id,
      actor: admin,
    });

    await expect(getTicketForUser(prisma, ticket.id, follower)).rejects.toThrow(
      "Ticket is not assigned to this CS Executive",
    );
  });

  it("lets Admin follow and unfollow themselves", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "admin-self-follow", "admin-self-follow-msg"),
    );
    const admin = await createUser(prisma, "ADMIN", "2061");

    await addTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: admin.id,
      actor: admin,
    });
    expect(
      await prisma.ticketFollower.findUnique({
        where: { ticketId_userId: { ticketId: ticket.id, userId: admin.id } },
      }),
    ).not.toBeNull();

    await removeTicketFollower(prisma, {
      ticketId: ticket.id,
      userId: admin.id,
      actor: admin,
    });
    expect(
      await prisma.ticketFollower.findUnique({
        where: { ticketId_userId: { ticketId: ticket.id, userId: admin.id } },
      }),
    ).toBeNull();
  });

  it("rejects executive follower mutations", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "no-mutate", "no-mutate-msg"),
    );
    const owner = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const other = await createUser(prisma, "CS_EXECUTIVE", "1349");
    await takeTicket(prisma, { ticketId: ticket.id, actor: owner });

    await expect(
      addTicketFollower(prisma, {
        ticketId: ticket.id,
        userId: other.id,
        actor: owner,
      }),
    ).rejects.toThrow("Only an Admin can change ticket followers");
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
  employeeId: string,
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
  extra: Partial<{ subject: string; textBody: string; customerEmail: string }> = {},
) {
  const customerEmail = extra.customerEmail ?? "customer@example.com";
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: extra.subject ?? "Printer issue",
    customerEmail,
    customerName: "Jordan Blake",
    fromAddress: customerEmail,
    toAddresses: ["support@pixofix.test"],
    textBody: extra.textBody ?? "The printer is offline.",
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
