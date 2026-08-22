import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  heartbeatTicketPresence,
  listTicketPresence,
} from "../../lib/tickets/server/presence";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

const tempPassword = "TempPassw0rd12";

describe("ticket presence heartbeat", () => {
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

  it("upserts the viewer and hides stale rows and the current user", async () => {
    const { admin, executive, ticket } = await seedAssigned(prisma);
    const now = new Date("2026-08-22T04:00:00.000Z");
    await heartbeatTicketPresence(prisma, {
      ticketId: ticket.id,
      actor: admin,
      state: "VIEWING",
      now: new Date("2026-08-22T03:59:30.000Z"),
    });
    await heartbeatTicketPresence(prisma, {
      ticketId: ticket.id,
      actor: executive,
      state: "REPLYING",
      now,
    });

    const forAdmin = await listTicketPresence(prisma, {
      ticketId: ticket.id,
      actor: admin,
      now,
    });
    expect(forAdmin).toMatchObject([
      { userId: executive.id, name: executive.name, state: "REPLYING" },
    ]);
    expect(forAdmin[0]?.line).toBe("CS Executive is drafting a reply");

    const stale = await listTicketPresence(prisma, {
      ticketId: ticket.id,
      actor: executive,
      now: new Date("2026-08-22T04:00:21.000Z"),
    });
    expect(stale).toEqual([]);
  });

  it("forbids an executive who does not own the ticket", async () => {
    const { ticket } = await seedAssigned(prisma);
    const other = await prisma.user.create({
      data: {
        employeeId: "1511",
        name: "Other Executive",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
      },
    });
    await expect(
      heartbeatTicketPresence(prisma, {
        ticketId: ticket.id,
        actor: { id: other.id, role: "CS_EXECUTIVE" },
        state: "VIEWING",
      }),
    ).rejects.toThrow(/not assigned/);
  });
});

async function seedAssigned(prisma: PrismaClient) {
  const passwordHash = await argon2.hash(tempPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  const admin = await prisma.user.create({
    data: {
      employeeId: "2061",
      name: "Admin User",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const executive = await prisma.user.create({
    data: {
      employeeId: "1510",
      name: "CS Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const mailbox = await prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "th-presence",
    gmailMessageId: "m-presence",
    subject: "Printer issue",
    customerEmail: "customer@example.com",
    fromAddress: "customer@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "The printer is offline.",
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
  });
  await prisma.ticketAssignment.create({
    data: {
      ticketId: ticket.id,
      assigneeId: executive.id,
      source: "ADMIN",
    },
  });
  return { admin, executive, ticket };
}
