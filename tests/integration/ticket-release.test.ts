import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ASSIGNMENT_ERRORS } from "../../lib/tickets/domain/assignment";
import { listTicketActivity } from "../../lib/tickets/server/ticket-activity";
import {
  ingestInboundEmail,
  releaseTicket,
  takeTicket,
} from "../../lib/tickets/server/ticket-service";

describe("releaseTicket reason", () => {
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

  it("requires a reason from an executive and writes TicketRelease plus Admin notifications", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const inactiveAdmin = await createUser(prisma, "ADMIN", "2062");
    await prisma.user.update({
      where: { id: inactiveAdmin.id },
      data: { accountStatus: "DISABLED" },
    });
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "release-reason", "m-1"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: executive });

    await expect(
      releaseTicket(prisma, { ticketId: ticket.id, actor: executive }),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.REASON_REQUIRED);

    await releaseTicket(prisma, {
      ticketId: ticket.id,
      actor: executive,
      reason: "  Needs a specialist on the next shift.  ",
    });

    const rows = await prisma.ticketRelease.findMany({
      where: { ticketId: ticket.id },
    });
    expect(rows).toEqual([
      expect.objectContaining({
        releasedById: executive.id,
        previousAssigneeId: executive.id,
        reason: "Needs a specialist on the next shift.",
      }),
    ]);

    const notifications = await prisma.notification.findMany({
      where: { ticketId: ticket.id, type: "TICKET_UPDATE" },
      orderBy: { userId: "asc" },
    });
    expect(notifications).toEqual([
      expect.objectContaining({
        userId: admin.id,
        title: "Ticket returned to the queue",
        body: `${ticket.number}: Needs a specialist on the next shift.`,
        dedupeKey: null,
      }),
    ]);

    const activity = await listTicketActivity(prisma, ticket.id);
    expect(activity).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "ASSIGNMENT",
          title: "Ticket released",
          detail: "Needs a specialist on the next shift.",
        }),
      ]),
    );
  });

  it("lets an Admin release without writing a reason row", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "2061");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1510");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "admin-release-reason", "m-2"),
    );
    await takeTicket(prisma, { ticketId: ticket.id, actor: executive });

    await releaseTicket(prisma, { ticketId: ticket.id, actor: admin });

    await expect(
      prisma.ticketRelease.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(0);
    const activity = await listTicketActivity(prisma, ticket.id);
    expect(activity.filter((item) => item.title === "Ticket released")).toEqual(
      [],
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
  employeeId: string,
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `User ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    fromAddress: "customer@example.com",
    customerEmail: "customer@example.com",
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: "Help needed",
    textBody: "Please assist.",
    sentAt: new Date("2026-08-23T10:00:00.000Z"),
  };
}
