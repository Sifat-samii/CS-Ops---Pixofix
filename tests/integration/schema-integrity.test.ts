import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { CLIENT_ERRORS } from "../../lib/clients/domain/errors";
import { createClient } from "../../lib/clients/server/client-service";
import { listTicketActivity } from "../../lib/tickets/server/ticket-activity";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("database integrity constraints", () => {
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

  it("keeps the one-open-thread unique index", async () => {
    const rows = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname
      FROM pg_indexes
      WHERE indexname = 'Ticket_mailboxId_gmailThreadId_open_key'
    `;
    expect(rows).toEqual([
      { indexname: "Ticket_mailboxId_gmailThreadId_open_key" },
    ]);
  });

  it("rejects a second open availability interval for the same user", async () => {
    const user = await createUser(prisma, "CS_EXECUTIVE");
    const workDate = new Date("2026-09-02T00:00:00.000Z");
    await prisma.availabilityInterval.create({
      data: {
        userId: user.id,
        workDate,
        status: "ONLINE",
        startedAt: new Date("2026-09-02T01:00:00.000Z"),
      },
    });
    await expect(
      prisma.availabilityInterval.create({
        data: {
          userId: user.id,
          workDate,
          status: "BUSY",
          startedAt: new Date("2026-09-02T02:00:00.000Z"),
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects overlapping pending leave for the same executive", async () => {
    const user = await createUser(prisma, "CS_EXECUTIVE");
    await prisma.leaveRequest.create({
      data: {
        userId: user.id,
        leaveType: "CASUAL",
        startDate: new Date("2026-09-07T00:00:00.000Z"),
        endDate: new Date("2026-09-09T00:00:00.000Z"),
        reason: "First request",
        status: "PENDING",
      },
    });
    await expect(
      prisma.leaveRequest.create({
        data: {
          userId: user.id,
          leaveType: "SICK",
          startDate: new Date("2026-09-09T00:00:00.000Z"),
          endDate: new Date("2026-09-10T00:00:00.000Z"),
          reason: "Overlaps the last day",
          status: "PENDING",
        },
      }),
    ).rejects.toThrow(/overlaps another pending or approved request/i);
  });

  it("rejects a second client contact with the same email in a different case", async () => {
    await createClient(prisma, {
      internalName: "BG",
      contacts: [{ name: "Eve", email: "eve@birdygrey.com", kind: "POC" }],
    });
    await expect(
      createClient(prisma, {
        internalName: "Other",
        contacts: [{ name: "Eve 2", email: "Eve@BirdyGrey.com", kind: "POC" }],
      }),
    ).rejects.toThrow(CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL);
  });

  it("allows the same INTERNAL staff email on many clients", async () => {
    await createClient(prisma, {
      internalName: "BG",
      contacts: [{ email: "danielle@pixofix.com", kind: "INTERNAL" }],
    });
    await expect(
      createClient(prisma, {
        internalName: "BR",
        contacts: [{ email: "Danielle@Pixofix.com", kind: "INTERNAL" }],
      }),
    ).resolves.toMatchObject({ internalName: "BR" });
  });

  it("lists ticket activity only for that ticket's audit rows", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-support",
      },
    });
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-a", "msg-a"),
    );
    const second = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-b", "msg-b"),
    );
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        targetId: executive.id,
        ticketId: second.ticket.id,
        action: "TICKET_ASSIGNED",
        details: { ticketId: second.ticket.id, source: "ADMIN" },
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        targetId: executive.id,
        ticketId: first.ticket.id,
        action: "TICKET_ASSIGNED",
        details: { ticketId: first.ticket.id, source: "ADMIN" },
      },
    });

    const activity = await listTicketActivity(prisma, first.ticket.id);
    const assignment = activity.filter((item) => item.kind === "ASSIGNMENT");
    expect(assignment).toHaveLength(1);
    expect(assignment[0]?.id).toContain("assign:");
  });
});

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId = role === "ADMIN" ? "2061" : "1348",
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: role === "ADMIN" ? "Admin User" : "Executive",
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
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
