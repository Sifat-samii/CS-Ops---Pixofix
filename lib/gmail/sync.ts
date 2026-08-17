import type { PrismaClient } from "../../generated/prisma/client";
import { getAntivirusScanner } from "../antivirus/factory";
import { ingestAttachment } from "../attachments/pipeline";
import { getObjectStore } from "../storage/factory";
import { ingestInboundEmail } from "../tickets/server/ticket-service";
import type { GmailAdapter } from "./types";

export async function syncMailbox(
  prisma: PrismaClient,
  adapter: GmailAdapter,
  mailboxId: string,
) {
  const mailbox = await prisma.emailMailbox.findUniqueOrThrow({
    where: { id: mailboxId },
    include: { cursor: true },
  });
  const startHistoryId = mailbox.cursor?.historyId ?? "0";
  const history = await adapter.listHistory(startHistoryId);
  if (history.requiresFullSync) {
    await prisma.emailSyncCursor.upsert({
      where: { mailboxId },
      create: { mailboxId, historyId: history.latestHistoryId },
      update: { historyId: history.latestHistoryId },
    });
    return { processed: 0, fullSyncRequired: true, ticketIds: [] as string[] };
  }

  let processed = 0;
  const ticketIds: string[] = [];
  for (const record of history.records) {
    const message = await adapter.getMessage(record.messageId);
    const ingested = await ingestInboundEmail(prisma, {
      mailboxId,
      gmailThreadId: message.threadId,
      gmailMessageId: message.id,
      subject: message.subject,
      customerEmail: message.from.email,
      customerName: message.from.name,
      fromAddress: message.from.email,
      toAddresses: message.to,
      textBody: message.textBody,
      htmlBody: message.htmlBody,
      inReplyTo: message.inReplyTo,
      referencesHeader: message.references,
      sentAt: message.sentAt,
    });
    ticketIds.push(ingested.ticket.id);
    if (!ingested.messageCreated) {
      processed += 1;
      continue;
    }
    for (const attachment of message.attachments) {
      try {
        await ingestAttachment(prisma, getObjectStore(), getAntivirusScanner(), {
          ticketId: ingested.ticket.id,
          mailboxId,
          fileName: attachment.filename,
          mimeType: attachment.mimeType,
          body: attachment.data,
        });
      } catch {
        await prisma.attachment.create({
          data: {
            ticketId: ingested.ticket.id,
            mailboxId,
            fileName: attachment.filename.replace(/[^\w.\- ()]/g, "_"),
            mimeType: attachment.mimeType,
            sizeBytes: attachment.data.byteLength,
            scanStatus: "FAILED",
            objectKey: `rejected/${ingested.ticket.id}/${attachment.filename}`,
          },
        });
      }
    }
    processed += 1;
  }

  await prisma.emailSyncCursor.upsert({
    where: { mailboxId },
    create: { mailboxId, historyId: history.latestHistoryId },
    update: { historyId: history.latestHistoryId },
  });
  return { processed, fullSyncRequired: false, ticketIds };
}
