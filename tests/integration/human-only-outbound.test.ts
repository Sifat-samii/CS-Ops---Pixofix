import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { processAiInsightJob } from "../../lib/jobs/processors";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("human-only outbound", () => {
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

  it("does not create outbound messages during ingest or AI jobs", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-support",
      },
    });
    const result = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-human-only-1",
      gmailMessageId: "msg-human-only-1",
      subject: "Need revision",
      customerEmail: "client@example.com",
      fromAddress: "client@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Please fix the color.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });

    await processAiInsightJob({ ticketId: result.ticket.id });

    const outbound = await prisma.ticketMessage.count({
      where: {
        ticketId: result.ticket.id,
        direction: "OUTBOUND",
      },
    });
    expect(outbound).toBe(0);
  });
});
