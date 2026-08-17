import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { FakeGmailAdapter } from "../../lib/gmail/fake";
import { syncMailbox } from "../../lib/gmail/sync";

describe("Gmail mailbox sync", () => {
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

  it("creates one ticket per Gmail thread and is idempotent", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-1",
      threadId: "th-1",
      subject: "VPN access",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      textBody: "I cannot connect.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      fullSyncRequired: false,
    });
    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      fullSyncRequired: false,
    });
    await expect(prisma.ticket.count()).resolves.toBe(1);
    await expect(prisma.ticketMessage.count()).resolves.toBe(1);
  });
});
