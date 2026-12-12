import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import type { GmailMessageManifest } from "../../lib/gmail/types";
import { repairTicketEmailResources } from "../../lib/tickets/server/repair-email-resources";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("historical email resource repair", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;
  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });
  beforeEach(async () => { await bridge.resetDb(); vi.stubEnv("OUTBOUND_EMAIL_ENABLED", "false"); });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => { await prisma.$disconnect(); await bridge.close(); });

  async function seed(suffix = "1") {
    const mailbox = await prisma.emailMailbox.upsert({ where: { address: "support@pixofix.test" }, create: { address: "support@pixofix.test", googleUserId: "g" }, update: {} });
    const email = { mailboxId: mailbox.id, gmailThreadId: `thread-${suffix}`, gmailMessageId: `gmail-${suffix}`, subject: "Files", customerEmail: "client@example.test", fromAddress: "client@example.test", toAddresses: [mailbox.address], textBody: "See proof", htmlBody: '<p>Proof</p><div class="gmail_signature"><img src="cid:logo"></div>', sentAt: new Date() };
    const { ticket } = await ingestInboundEmail(prisma, email);
    const message = await prisma.ticketMessage.findFirstOrThrow({ where: { ticketId: ticket.id } });
    const manifest: GmailMessageManifest = { id: email.gmailMessageId, threadId: email.gmailThreadId, subject: email.subject, from: { email: email.fromAddress }, to: email.toAddresses, cc: [], textBody: email.textBody, htmlBody: email.htmlBody, sentAt: email.sentAt, attachments: [{ filename: "proof.pdf", mimeType: "application/pdf", sizeBytes: 20, gmailPartId: "1", contentDisposition: "attachment" }, { filename: "image001.png", mimeType: "image/png", sizeBytes: 30, gmailPartId: "2", contentId: "logo", contentDisposition: "inline" }] };
    await prisma.attachment.createMany({ data: [{ ticketId: ticket.id, mailboxId: mailbox.id, fileName: "proof.pdf", mimeType: "application/pdf", sizeBytes: 20, objectKey: "original-proof", scanStatus: "CLEAN" }, { ticketId: ticket.id, mailboxId: mailbox.id, fileName: "image001.png", mimeType: "image/png", sizeBytes: 30, objectKey: "original-logo", scanStatus: "CLEAN" }] });
    return { ticket, message, manifest };
  }

  it("defaults to dry-run, repairs only metadata when applied, and is idempotent", async () => {
    const { ticket, message, manifest } = await seed();
    const getAdapter = () => ({ getMessageManifest: async () => manifest });
    const dry = await repairTicketEmailResources(prisma, { ticketId: ticket.id, getAdapter });
    expect(dry.updatedAttachments).toBe(2);
    expect(await prisma.attachment.count({ where: { messageId: null } })).toBe(2);
    const applied = await repairTicketEmailResources(prisma, { apply: true, ticketId: ticket.id, getAdapter });
    expect(applied.updatedAttachments).toBe(2);
    const rows = await prisma.attachment.findMany({ orderBy: { fileName: "asc" } });
    expect(rows.map((row) => row.objectKey).sort()).toEqual(["original-logo", "original-proof"]);
    expect(rows.every((row) => row.messageId === message.id)).toBe(true);
    expect(rows.find((row) => row.fileName === "image001.png")?.emailResourceKind).toBe("DECORATIVE");
    expect((await repairTicketEmailResources(prisma, { apply: true, ticketId: ticket.id, getAdapter })).updatedAttachments).toBe(0);
  });

  it("keeps ambiguous sources unverified and tolerates unavailable original messages", async () => {
    const { ticket, message, manifest } = await seed();
    await prisma.ticketMessage.create({ data: { ticketId: ticket.id, gmailMessageId: "gmail-another", direction: "OUTBOUND", fromAddress: "support@pixofix.test", toAddresses: ["client@example.test"], subject: "Files", textBody: "Proof", sentAt: new Date() } });
    const getAdapter = () => ({ getMessageManifest: async (id: string) => ({ ...manifest, id }) });
    const result = await repairTicketEmailResources(prisma, { apply: true, ticketId: ticket.id, getAdapter });
    expect(result.unmatchedAttachments).toBe(1);
    expect((await prisma.attachment.findFirstOrThrow({ where: { fileName: "proof.pdf" } })).messageId).toBeNull();
    expect((await prisma.attachment.findFirstOrThrow({ where: { fileName: "image001.png" } })).emailResourceKind).toBe("DECORATIVE");
    const failed = await repairTicketEmailResources(prisma, { apply: true, ticketId: ticket.id, getAdapter: () => ({ getMessageManifest: async () => { throw new Error("unavailable"); } }) });
    expect(failed.unavailableMessages).toBe(2);
    expect(await prisma.ticketMessage.count()).toBe(2);
    expect(await prisma.ticketMessage.findUnique({ where: { id: message.id } })).not.toBeNull();
  });

  it("supports resumable batches and refuses an enabled outbound environment", async () => {
    const one = await seed("1");
    const two = await seed("2");
    const manifests = new Map([one, two].map((row) => [row.manifest.id, row.manifest]));
    const getAdapter = () => ({ getMessageManifest: async (id: string) => manifests.get(id)! });
    let readerCalls = 0;
    const together = await repairTicketEmailResources(prisma, { getAdapter: () => { readerCalls += 1; return getAdapter(); } });
    expect(together.processedTickets).toBe(2);
    expect(readerCalls).toBe(1);
    const first = await repairTicketEmailResources(prisma, { batchSize: 1, getAdapter });
    expect(first.processedTickets).toBe(1);
    expect(first.nextCursor).toBeTruthy();
    const second = await repairTicketEmailResources(prisma, { batchSize: 1, afterId: first.nextCursor!, getAdapter });
    expect(second.processedTickets).toBe(1);
    expect(second.nextCursor).toBeNull();
    vi.stubEnv("OUTBOUND_EMAIL_ENABLED", "true");
    await expect(repairTicketEmailResources(prisma, { getAdapter })).rejects.toThrow(/outbound email.*off/i);
  });
});
