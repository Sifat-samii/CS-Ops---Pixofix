import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import { processSlaBreaches } from "../../lib/tickets/server/sla-worker";

describe("SLA breach worker", () => {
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

  it("records a FIRST_RESPONSE_BREACH once when first response is past due", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-support-sla",
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-sla-fr",
      gmailMessageId: "msg-sla-fr",
      subject: "Need help",
      customerEmail: "client@example.com",
      fromAddress: "client@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Please help.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });

    const pastDue = new Date("2026-08-16T01:00:00.000Z");
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        firstResponseDueAt: pastDue,
        firstRespondedAt: null,
      },
    });

    const now = new Date("2026-08-16T02:00:00.000Z");
    const firstCount = await processSlaBreaches(prisma, now);
    expect(firstCount).toBe(1);

    const events = await prisma.slaEvent.findMany({
      where: { ticketId: ticket.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe("FIRST_RESPONSE_BREACH");

    const secondCount = await processSlaBreaches(prisma, now);
    expect(secondCount).toBe(0);
    await expect(
      prisma.slaEvent.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(1);
  });

  it("records a RESOLUTION_BREACH when resolution is past due", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "portal@pixofix.test",
        googleUserId: "google-portal-sla",
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-sla-res",
      gmailMessageId: "msg-sla-res",
      subject: "Still open",
      customerEmail: "client@example.com",
      fromAddress: "client@example.com",
      toAddresses: ["portal@pixofix.test"],
      textBody: "Please resolve.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        firstRespondedAt: new Date("2026-08-16T00:30:00.000Z"),
        resolutionDueAt: new Date("2026-08-16T01:00:00.000Z"),
        resolvedAt: null,
        status: "IN_PROGRESS",
      },
    });

    const now = new Date("2026-08-16T02:00:00.000Z");
    const count = await processSlaBreaches(prisma, now);
    expect(count).toBe(1);

    const events = await prisma.slaEvent.findMany({
      where: { ticketId: ticket.id, kind: "RESOLUTION_BREACH" },
    });
    expect(events).toHaveLength(1);
  });

  it("skips closed and non-actionable tickets", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "noise@pixofix.test",
        googleUserId: "google-noise-sla",
      },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-sla-skip",
      gmailMessageId: "msg-sla-skip",
      subject: "Skip me",
      customerEmail: "client@example.com",
      fromAddress: "client@example.com",
      toAddresses: ["noise@pixofix.test"],
      textBody: "Ignore.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        actionable: false,
        firstResponseDueAt: new Date("2026-08-16T01:00:00.000Z"),
      },
    });

    const count = await processSlaBreaches(
      prisma,
      new Date("2026-08-16T02:00:00.000Z"),
    );
    expect(count).toBe(0);
  });
});
