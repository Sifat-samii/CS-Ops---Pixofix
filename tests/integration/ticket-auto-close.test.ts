import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { AUTO_CLOSE_REASON } from "../../lib/tickets/domain/follow-up";
import { closeResolvedTickets } from "../../lib/tickets/server/auto-close-worker";
import {
  changeTicketStatus,
  ingestInboundEmail,
} from "../../lib/tickets/server/ticket-service";

describe("solved auto-close worker", () => {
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

  it("closes tickets that have been solved for four days", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-auto-close",
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-auto-close",
      gmailMessageId: "msg-auto-close",
      subject: "Printer issue",
      customerEmail: "customer@example.com",
      fromAddress: "customer@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "The printer is offline.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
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
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "RESOLVED",
      actor: admin,
      reason: "Solved",
    });
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { resolvedAt: new Date("2026-08-20T00:00:00.000Z") },
    });

    const closed = await closeResolvedTickets(
      prisma,
      new Date("2026-08-24T00:00:00.000Z"),
    );
    const fresh = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });

    expect(closed).toBe(1);
    expect(fresh.status).toBe("CLOSED");
    await expect(
      prisma.ticketStatusEvent.count({
        where: {
          ticketId: ticket.id,
          toStatus: "CLOSED",
          reason: AUTO_CLOSE_REASON,
        },
      }),
    ).resolves.toBe(1);
  });

  it("leaves recently solved tickets open", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-auto-close-fresh",
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-fresh",
      gmailMessageId: "msg-fresh",
      subject: "Printer issue",
      customerEmail: "customer@example.com",
      fromAddress: "customer@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "The printer is offline.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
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
    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "RESOLVED",
      actor: admin,
      reason: "Solved",
    });

    const closed = await closeResolvedTickets(
      prisma,
      new Date("2026-08-16T12:00:00.000Z"),
    );
    const fresh = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });

    expect(closed).toBe(0);
    expect(fresh.status).toBe("RESOLVED");
  });
});
