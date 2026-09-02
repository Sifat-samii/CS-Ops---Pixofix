import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { hasUnreadInbound } from "../../lib/tickets/domain/read-cursor";
import {
  ingestInboundEmail,
  listUnreadInboundByTicketIds,
  markTicketRead,
} from "../../lib/tickets/server/ticket-service";

describe("markTicketRead", () => {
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

  it("stores a read cursor that clears unread inbound for the viewer", async () => {
    const mailbox = await createMailbox(prisma);
    const viewer = await createUser(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "read-cursor", "msg-1"),
    );
    const latestInboundAt = await prisma.ticketMessage.findFirstOrThrow({
      where: { ticketId: ticket.id, direction: "INBOUND" },
      select: { sentAt: true },
    });

    expect(
      hasUnreadInbound({
        latestInboundAt: latestInboundAt.sentAt,
        lastReadAt: null,
      }),
    ).toBe(true);

    const readAt = new Date("2026-08-23T12:00:00.000Z");
    await markTicketRead(prisma, {
      userId: viewer.id,
      ticketId: ticket.id,
      now: readAt,
    });

    const cursor = await prisma.ticketReadCursor.findUniqueOrThrow({
      where: {
        userId_ticketId: {
          userId: viewer.id,
          ticketId: ticket.id,
        },
      },
    });

    expect(cursor.lastReadAt).toEqual(readAt);
    expect(
      hasUnreadInbound({
        latestInboundAt: latestInboundAt.sentAt,
        lastReadAt: cursor.lastReadAt,
      }),
    ).toBe(false);
  });

  it("reports unread inbound per ticket the actor can see", async () => {
    const mailbox = await createMailbox(prisma);
    const owner = await createUser(prisma, "1348");
    const stranger = await createUser(prisma, "1349");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "unread-list", "unread-msg"),
    );
    await prisma.ticketAssignment.create({
      data: { ticketId: ticket.id, assigneeId: owner.id, source: "SELF" },
    });

    const asOwner = await listUnreadInboundByTicketIds(prisma, {
      actor: owner,
      ticketIds: [ticket.id],
    });
    expect(asOwner[ticket.id]).toBe(true);

    const asStranger = await listUnreadInboundByTicketIds(prisma, {
      actor: stranger,
      ticketIds: [ticket.id],
    });
    expect(asStranger[ticket.id]).toBeUndefined();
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

async function createUser(prisma: PrismaClient, employeeId = "1348") {
  return prisma.user.create({
    data: {
      employeeId,
      name: `Executive ${employeeId}`,
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  const fromAddress = "customer@example.com";
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    fromAddress,
    customerEmail: fromAddress,
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: "Help needed",
    textBody: "Please assist.",
    sentAt: new Date("2026-08-23T10:00:00.000Z"),
  };
}
