import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { resetAntivirusScannerForTests } from "../../lib/antivirus/factory";
import { ingestAttachment } from "../../lib/attachments/pipeline";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { connectMailbox } from "../../lib/gmail/connect";
import { FakeGmailAdapter } from "../../lib/gmail/fake";
import { processGmailIngestRetries } from "../../lib/gmail/ingest-retry";
import { maintainGmailMailboxes } from "../../lib/gmail/maintain";
import { recoverStaleEmailEvents } from "../../lib/jobs/processors";
import { GMAIL_SYNC_RECORD_CHUNK, syncMailbox } from "../../lib/gmail/sync";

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

  afterEach(() => {
    vi.unstubAllEnvs();
    resetAntivirusScannerForTests();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("stores MIME metadata and distinguishes useful inline images from signature graphics", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({ id: "m-images", threadId: "th-images", subject: "Proof",
      from: { email: "ada@example.com" }, to: [mailbox.address], cc: [],
      textBody: "Please review this proof.",
      htmlBody: '<p>Please review this proof.</p><img src="cid:proof"><div class="gmail_signature"><img src="cid:logo"></div>',
      sentAt: new Date(), attachments: ["proof", "logo"].map((name, index) => ({
        filename: `${name}.png`, mimeType: "image/png", sizeBytes: 5, data: Buffer.from("image"),
        gmailPartId: `1.${index}`, contentId: name, contentDisposition: "inline",
      })) });
    await syncMailbox(prisma, gmail, mailbox.id);
    expect(await prisma.attachment.findMany({ orderBy: { fileName: "asc" } })).toMatchObject([
      { fileName: "logo.png", gmailPartId: "1.1", contentId: "logo", contentDisposition: "inline", emailResourceKind: "DECORATIVE" },
      { fileName: "proof.png", gmailPartId: "1.0", contentId: "proof", contentDisposition: "inline", emailResourceKind: "BODY_IMAGE" },
    ]);
  });

  it("keeps MIME metadata on attachment rows rejected by the ingest pipeline", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({ id: "m-rejected", threadId: "th-rejected", subject: "Attachment",
      from: { email: "ada@example.com" }, to: [mailbox.address], cc: [], textBody: "See attached.",
      sentAt: new Date(), attachments: [{ filename: "app.exe", mimeType: "application/x-msdownload",
        sizeBytes: 4, data: Buffer.from("file"), gmailPartId: "3", contentId: "file@client",
        contentDisposition: "attachment" }] });
    await syncMailbox(prisma, gmail, mailbox.id);
    expect(await prisma.attachment.findFirst()).toMatchObject({ scanStatus: "FAILED",
      gmailPartId: "3", contentId: "file@client", contentDisposition: "attachment", emailResourceKind: "FILE" });
  });

  it("keeps MIME metadata when antivirus returns FAILED and defaults explicit uploads to FILE", async () => {
    vi.stubEnv("ANTIVIRUS_FORCE_RESULT", "FAILED");
    resetAntivirusScannerForTests();
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({ id: "m-scan-failed", threadId: "th-scan-failed", subject: "Proof",
      from: { email: "ada@example.com" }, to: [mailbox.address], cc: [], textBody: "See file.",
      sentAt: new Date(), attachments: [{ filename: "proof.pdf", mimeType: "application/pdf", sizeBytes: 5,
        data: Buffer.from("%PDF-"), gmailPartId: "2", contentId: "proof", contentDisposition: "attachment" }] });
    await syncMailbox(prisma, gmail, mailbox.id);
    const stored = await prisma.attachment.findFirstOrThrow();
    expect(stored).toMatchObject({ scanStatus: "FAILED", gmailPartId: "2", contentId: "proof",
      contentDisposition: "attachment", emailResourceKind: "FILE" });
    const uploaded = await ingestAttachment(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      ticketId: stored.ticketId, mailboxId: mailbox.id, fileName: "uploaded.png", mimeType: "image/png", body: Buffer.from("image"),
    });
    expect(uploaded).toMatchObject({ emailResourceKind: "FILE", gmailPartId: null, contentId: null });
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
    });
    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 0,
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

  it("stores inbound Gmail attachments on the created message", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    const pdf = Buffer.from("%PDF-proof");
    gmail.seed({
      id: "m-att",
      threadId: "th-att",
      subject: "Proofs",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "See attached.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [
        {
          filename: "proof.pdf",
          mimeType: "application/pdf",
          sizeBytes: pdf.byteLength,
          data: pdf,
        },
      ],
    });

    await syncMailbox(prisma, gmail, mailbox.id);
    const stored = await prisma.attachment.findFirst({
      where: { fileName: "proof.pdf" },
    });
    expect(stored?.messageId).toBeTruthy();
    const message = await prisma.ticketMessage.findFirst({
      where: { gmailMessageId: "m-att" },
    });
    expect(stored?.messageId).toBe(message?.id);
  });

  it("stores mailbox-authored Gmail attachments on the outbound message", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.seed({
      id: "m-1",
      threadId: "th-out-att",
      subject: "VPN access",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "I cannot connect.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });
    const pdf = Buffer.from("%PDF-reply");
    gmail.seed({
      id: "m-2",
      threadId: "th-out-att",
      subject: "Re: VPN access",
      from: { email: "support@pixofix.test" },
      to: ["ada@example.com"],
      cc: [],
      textBody: "We are looking into this.",
      sentAt: new Date(),
      attachments: [
        {
          filename: "reply.pdf",
          mimeType: "application/pdf",
          sizeBytes: pdf.byteLength,
          data: pdf,
        },
      ],
    });

    await syncMailbox(prisma, gmail, mailbox.id);
    const stored = await prisma.attachment.findFirst({
      where: { fileName: "reply.pdf" },
    });
    const message = await prisma.ticketMessage.findFirst({
      where: { gmailMessageId: "m-2" },
    });
    expect(stored?.messageId).toBe(message?.id);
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

  it("ingests later mail when an earlier getMessage throws", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    gmail.failGetMessageIds.add("m-bad");
    gmail.seed({
      id: "m-bad",
      threadId: "th-bad",
      subject: "Broken payload",
      from: { email: "ada@example.com", name: "Ada" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "This get fails.",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
      attachments: [],
    });
    gmail.seed({
      id: "m-ok",
      threadId: "th-ok",
      subject: "Still ingest me",
      from: { email: "grace@example.com", name: "Grace" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "Later mail must not wait.",
      sentAt: new Date("2026-08-16T01:00:00.000Z"),
      attachments: [],
    });

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      remaining: 0,
    });
    await expect(prisma.ticket.count()).resolves.toBe(1);
    const retry = await prisma.gmailIngestRetry.findUniqueOrThrow({
      where: {
        mailboxId_gmailMessageId: {
          mailboxId: mailbox.id,
          gmailMessageId: "m-bad",
        },
      },
    });
    expect(retry.status).toBe("QUEUED");
    const cursor = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(cursor.historyId).toBe("100");
    expect(cursor.lastError).toBeNull();

    gmail.failGetMessageIds.delete("m-bad");
    await processGmailIngestRetries(prisma, { getAdapter: () => gmail });
    await expect(prisma.ticket.count()).resolves.toBe(2);
    await expect(
      prisma.gmailIngestRetry.findUnique({
        where: {
          mailboxId_gmailMessageId: {
            mailboxId: mailbox.id,
            gmailMessageId: "m-bad",
          },
        },
      }),
    ).resolves.toBeNull();
  });

  it("does not advance historyId until a large listing is fully handled", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    const gmail = new FakeGmailAdapter();
    const total = GMAIL_SYNC_RECORD_CHUNK + 1;
    for (let index = 1; index <= total; index += 1) {
      const id = `m-${String(index).padStart(3, "0")}`;
      gmail.seed({
        id,
        threadId: `th-${id}`,
        subject: `Request ${index}`,
        from: { email: `ada${index}@example.com` },
        to: ["support@pixofix.test"],
        cc: [],
        textBody: "Please help.",
        sentAt: new Date("2026-08-16T00:00:00.000Z"),
        attachments: [],
      });
    }

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: GMAIL_SYNC_RECORD_CHUNK,
      remaining: 1,
    });
    const mid = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(mid.historyId).toBe("0");
    expect(mid.lastSuccessfulSyncAt).toBeNull();

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      remaining: 0,
    });
    const done = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(done.historyId).toBe("100");
    expect(done.lastSuccessfulSyncAt).toBeInstanceOf(Date);
    await expect(prisma.ticket.count()).resolves.toBe(total);
  });

  it("keeps catch-up armed until a recover listing is fully handled", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    await prisma.emailSyncCursor.create({
      data: {
        mailboxId: mailbox.id,
        historyId: "100",
        consecutiveFailureCount: 3,
        lastSuccessfulSyncAt: new Date("2026-08-16T00:00:00.000Z"),
      },
    });
    const gmail = new FakeGmailAdapter();
    const total = GMAIL_SYNC_RECORD_CHUNK + 1;
    for (let index = 1; index <= total; index += 1) {
      const id = `m-${String(index).padStart(3, "0")}`;
      gmail.seed({
        id,
        threadId: `th-${id}`,
        subject: `Recover ${index}`,
        from: { email: `ada${index}@example.com` },
        to: ["support@pixofix.test"],
        cc: [],
        textBody: "Catch-up mail.",
        sentAt: new Date("2026-08-16T00:00:00.000Z"),
        attachments: [],
      });
    }

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      recoveredHistory: true,
      remaining: 1,
    });
    const mid = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(mid.consecutiveFailureCount).toBeGreaterThan(0);
    expect(mid.historyId).toBe("100");
  });

  it("catch-up lists messages when historyId moves with no messagesAdded", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-1" },
    });
    await prisma.emailSyncCursor.create({
      data: {
        mailboxId: mailbox.id,
        historyId: "100",
        consecutiveFailureCount: 0,
        lastSuccessfulSyncAt: new Date("2026-08-16T00:00:00.000Z"),
      },
    });
    const gmail = new FakeGmailAdapter();
    gmail.latestHistoryId = "200";
    gmail.omitFromHistoryIds.add("m-gap");
    gmail.seed({
      id: "m-gap",
      threadId: "th-gap",
      subject: "History gap",
      from: { email: "ada@example.com" },
      to: ["support@pixofix.test"],
      cc: [],
      textBody: "Please help.",
      sentAt: new Date("2026-08-16T12:00:00.000Z"),
      attachments: [],
    });

    await expect(syncMailbox(prisma, gmail, mailbox.id)).resolves.toMatchObject({
      processed: 1,
      recoveredHistory: true,
      remaining: 0,
    });
    await expect(prisma.ticket.count()).resolves.toBe(1);
    const done = await prisma.emailSyncCursor.findUniqueOrThrow({
      where: { mailboxId: mailbox.id },
    });
    expect(done.historyId).toBe("200");
    expect(done.consecutiveFailureCount).toBe(0);
  });
});
