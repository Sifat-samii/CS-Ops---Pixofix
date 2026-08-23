import type { PrismaClient } from "../../generated/prisma/client";
import { getAntivirusScanner } from "../antivirus/factory";
import { ingestAttachment } from "../attachments/pipeline";
import { getObjectStore } from "../storage/factory";
import { isMailboxOutbound } from "../tickets/domain/mailbox-direction";
import {
  ingestInboundEmail,
  InboundEmailSkippedError,
  ingestMailboxAuthoredMessage,
} from "../tickets/server/ticket-service";
import type { GmailAdapter } from "./types";

function inboundFromGmail(
  mailboxId: string,
  message: Awaited<ReturnType<GmailAdapter["getMessage"]>>,
) {
  return {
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
  };
}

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
    const payload = inboundFromGmail(mailboxId, message);

    if (isMailboxOutbound(message.from.email, mailbox.address)) {
      const ingested = await ingestMailboxAuthoredMessage(prisma, payload);
      if (ingested.ticket?.actionable) {
        ticketIds.push(ingested.ticket.id);
      }
      processed += 1;
      continue;
    }

    try {
      const ingested = await ingestInboundEmail(prisma, payload);
      if (ingested.ticket.actionable) {
        ticketIds.push(ingested.ticket.id);
      }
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
    } catch (error) {
      if (error instanceof InboundEmailSkippedError) {
        processed += 1;
        continue;
      }
      throw error;
    }
  }

  await prisma.emailSyncCursor.upsert({
    where: { mailboxId },
    create: { mailboxId, historyId: history.latestHistoryId },
    update: { historyId: history.latestHistoryId },
  });
  return { processed, fullSyncRequired: false, ticketIds };
}
