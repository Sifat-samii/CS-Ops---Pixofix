import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { connectMailbox } from "../../lib/gmail/connect";
import { FakeGmailAdapter } from "../../lib/gmail/fake";
import { maintainGmailMailboxes } from "../../lib/gmail/maintain";
import { recoverStaleEmailEvents } from "../../lib/jobs/processors";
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

  it("creates at most one non-closed ticket per Gmail thread and is idempotent", async () => {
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
      cc: [],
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

  it("persists Conversation CC from the Gmail Cc header", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-cc",
      threadId: "th-cc",
      subject: "Recolor",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: ["studio@client.com"],
      textBody: "Please recolor these files.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });

    await syncMailbox(prisma, gmail, mailbox.id);
    const stored = await prisma.ticketMessage.findFirst({
      where: { gmailMessageId: "m-cc" },
    });
    expect(stored?.ccAddresses).toEqual(["studio@client.com"]);
  });

  it("creates a ticket for mail that arrives after the initial sync", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-initial",
      threadId: "th-initial",
      subject: "Initial request",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "Please help with the first request.",
      sentAt: new Date(),
      attachments: [],
    });

    await syncMailbox(prisma, gmail, mailbox.id);

    gmail.requiresFullSync = true;
    gmail.seed({
      id: "m-later",
      threadId: "th-later",
      subject: "Later request",
      from: { email: "grace@example.com", name: "Grace" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "This arrived after the first sync.",
      sentAt: new Date(),
      attachments: [],
    });

    await syncMailbox(prisma, gmail, mailbox.id);
    await expect(prisma.ticket.count()).resolves.toBe(2);
    await expect(prisma.ticketMessage.count()).resolves.toBe(2);
  });

  it("continues past a deleted Gmail history record", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seedDeleted("m-deleted", "th-deleted");
    gmail.seed({
      id: "m-valid",
      threadId: "th-valid",
      subject: "Still needs a ticket",
      from: { email: "grace@example.com", name: "Grace" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "Do not let the deleted record block this email.",
      sentAt: new Date(),
      attachments: [],
    });

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 2,
      skippedMissing: 1,
    });
    await expect(prisma.ticket.count()).resolves.toBe(1);
  });

  it("reclaims a stale processing event after a worker interruption", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const event = await prisma.emailEvent.create({
      data: {
        mailboxId: mailbox.id,
        providerEventId: "push-stale",
        status: "PROCESSING",
      },
    });
    await prisma.emailEvent.update({
      where: { id: event.id },
      data: { updatedAt: new Date("2026-08-24T09:00:00.000Z") },
    });

    await recoverStaleEmailEvents(prisma, {
      now: new Date("2026-08-24T09:10:00.000Z"),
      leaseMs: 5 * 60_000,
    });

    await expect(
      prisma.emailEvent.findUniqueOrThrow({ where: { id: event.id } }),
    ).resolves.toMatchObject({
      status: "QUEUED",
      lastError: "WorkerLeaseExpired",
    });
  });

  it("records mailbox-authored Gmail as outbound on an existing thread", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-1",
      threadId: "th-out",
      subject: "VPN access",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "I cannot connect.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });
    gmail.seed({
      id: "m-2",
      threadId: "th-out",
      subject: "Re: VPN access",
      from: { email: "support@pixofix.test" },
      to: ["ada@example.com"],
      cc: [],
      textBody: "We are looking into this.",
      sentAt: new Date(),
      attachments: [],
    });

    await syncMailbox(prisma, gmail, mailbox.id);

    const ticket = await prisma.ticket.findFirstOrThrow({
      include: { messages: { orderBy: { sentAt: "asc" } } },
    });
    expect(ticket.customerEmail).toBe("ada@example.com");
    expect(ticket.messages.map((message) => message.direction)).toEqual([
      "INBOUND",
      "OUTBOUND",
    ]);
  });

  it("does not create a customer ticket from a sent-only mailbox stub", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-sent",
      threadId: "th-sent-only",
      subject: "Following up",
      from: { email: "support@pixofix.test" },
      to: ["ada@example.com"],
      cc: [],
      textBody: "Just checking in.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      ticketIds: [],
    });
    await expect(prisma.ticket.count()).resolves.toBe(0);
  });

  it("connectMailbox seeds the cursor from the first watch", async () => {
    const gmail = new FakeGmailAdapter();
    gmail.latestHistoryId = "50";
    const connected = await connectMailbox(prisma, {
      address: "support@pixofix.com",
      googleUserId: "google-support",
      adapter: gmail,
    });
    expect(connected.historyId).toBe("50");
    const cursor = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: connected.mailboxId },
    });
    expect(cursor.historyId).toBe("50");
    expect(cursor.watchExpiry).toBeInstanceOf(Date);
  });

  it("renews watch expiry without moving an existing historyId", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    await prisma.emailSyncCursor.create({
      data: {
        mailboxId: mailbox.id,
        historyId: "100",
        watchExpiry: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    const gmail = new FakeGmailAdapter();
    gmail.latestHistoryId = "999";
    const now = new Date("2026-08-22T00:00:00.000Z");

    await maintainGmailMailboxes(prisma, {
      now,
      getAdapter: () => gmail,
      shouldMaintain: () => true,
      lastFallbackAt: new Map([[mailbox.id, now.getTime()]]),
      fallbackIntervalMs: 60_000,
    });

    const cursor = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(cursor.historyId).toBe("100");
    expect(cursor.watchExpiry?.getTime()).toBeGreaterThan(
      Date.parse("2026-08-22T00:00:00.000Z"),
    );
  });
});
