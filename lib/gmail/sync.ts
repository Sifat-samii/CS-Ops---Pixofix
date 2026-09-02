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
import type { GmailAdapter, GmailHistoryRecord } from "./types";

const HISTORY_RECONCILE_OVERLAP_MS = 24 * 60 * 60 * 1000;

export class GmailSyncBatchError extends Error {
  constructor(readonly failureCount: number) {
    super(`Gmail sync left ${failureCount} record(s) for retry`);
    this.name = "GmailSyncBatchError";
  }
}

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
    ccAddresses: message.cc ?? [],
    textBody: message.textBody,
    htmlBody: message.htmlBody,
    inReplyTo: message.inReplyTo,
    referencesHeader: message.references,
    sentAt: message.sentAt,
  };
}

function gmailErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") {
    return null;
  }
  const candidate = error as {
    code?: unknown;
    response?: { status?: unknown };
  };
  const status = candidate.code ?? candidate.response?.status;
  return typeof status === "number" ? status : Number(status) || null;
}

function isMissingGmailMessage(error: unknown): boolean {
  return gmailErrorStatus(error) === 404;
}

function safeErrorCategory(error: unknown): string {
  if (error instanceof Error && error.name) {
    return error.name.slice(0, 120);
  }
  const status = gmailErrorStatus(error);
  return status ? `GmailHttp${status}` : "UnknownError";
}

function uniqueRecords(records: GmailHistoryRecord[]): GmailHistoryRecord[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    if (seen.has(record.messageId)) {
      return false;
    }
    seen.add(record.messageId);
    return true;
  });
}

async function ingestRecord(
  prisma: PrismaClient,
  adapter: GmailAdapter,
  mailbox: { id: string; address: string },
  record: GmailHistoryRecord,
): Promise<{ ticketIds: string[]; skippedMissing: boolean }> {
  let message: Awaited<ReturnType<GmailAdapter["getMessage"]>>;
  try {
    message = await adapter.getMessage(record.messageId);
  } catch (error) {
    if (isMissingGmailMessage(error)) {
      return { ticketIds: [], skippedMissing: true };
    }
    throw error;
  }

  const payload = inboundFromGmail(mailbox.id, message);
  if (isMailboxOutbound(message.from.email, mailbox.address)) {
    const ingested = await ingestMailboxAuthoredMessage(prisma, payload);
    return {
      ticketIds: ingested.ticket?.actionable ? [ingested.ticket.id] : [],
      skippedMissing: false,
    };
  }

  try {
    const ingested = await ingestInboundEmail(prisma, payload);
    if (ingested.messageCreated) {
      for (const attachment of message.attachments) {
        try {
          await ingestAttachment(prisma, getObjectStore(), getAntivirusScanner(), {
            ticketId: ingested.ticket.id,
            mailboxId: mailbox.id,
            fileName: attachment.filename,
            mimeType: attachment.mimeType,
            body: attachment.data,
          });
        } catch {
          await prisma.attachment.create({
            data: {
              ticketId: ingested.ticket.id,
              mailboxId: mailbox.id,
              fileName: attachment.filename.replace(/[^\w.\- ()]/g, "_"),
              mimeType: attachment.mimeType,
              sizeBytes: attachment.data.byteLength,
              scanStatus: "FAILED",
              objectKey: `rejected/${ingested.ticket.id}/${attachment.filename}`,
            },
          });
        }
      }
    }
    return {
      ticketIds: ingested.ticket.actionable ? [ingested.ticket.id] : [],
      skippedMissing: false,
    };
  } catch (error) {
    if (error instanceof InboundEmailSkippedError) {
      return { ticketIds: [], skippedMissing: false };
    }
    throw error;
  }
}

export async function syncMailbox(
  prisma: PrismaClient,
  adapter: GmailAdapter,
  mailboxId: string,
) {
  const startedAt = new Date();
  const mailbox = await prisma.emailMailbox.findUniqueOrThrow({
    where: { id: mailboxId },
    include: { cursor: true },
  });
  const startHistoryId = mailbox.cursor?.historyId ?? "0";

  await prisma.emailSyncCursor.upsert({
    where: { mailboxId },
    create: { mailboxId, historyId: startHistoryId, lastAttemptAt: startedAt },
    update: { lastAttemptAt: startedAt },
  });

  try {
    const history = await adapter.listHistory(startHistoryId);
    let records = history.records;
    let latestHistoryId = history.latestHistoryId;
    let watchExpiry: Date | undefined;
    let recoveredHistory = false;

    if (history.requiresFullSync) {
      const watch = await adapter.renewWatch();
      const lastSuccessfulSyncAt =
        mailbox.cursor?.lastSuccessfulSyncAt ?? mailbox.cursor?.updatedAt ?? startedAt;
      const reconcileSince = new Date(
        lastSuccessfulSyncAt.getTime() - HISTORY_RECONCILE_OVERLAP_MS,
      );
      records = await adapter.listMessagesSince(reconcileSince);
      latestHistoryId = watch.historyId;
      watchExpiry = watch.expiration;
      recoveredHistory = true;
    }

    let processed = 0;
    let skippedMissing = 0;
    const ticketIds = new Set<string>();
    const failures: unknown[] = [];

    for (const record of uniqueRecords(records)) {
      try {
        const result = await ingestRecord(prisma, adapter, mailbox, record);
        processed += 1;
        if (result.skippedMissing) {
          skippedMissing += 1;
        }
        for (const ticketId of result.ticketIds) {
          ticketIds.add(ticketId);
        }
      } catch (error) {
        failures.push(error);
      }
    }

    if (failures.length > 0) {
      throw new GmailSyncBatchError(failures.length);
    }

    const completedAt = new Date();
    await prisma.emailSyncCursor.update({
      where: { mailboxId },
      data: {
        historyId: latestHistoryId,
        watchExpiry,
        lastSuccessfulSyncAt: completedAt,
        lastAttemptAt: startedAt,
        lastError: null,
        consecutiveFailureCount: 0,
      },
    });

    return {
      processed,
      skippedMissing,
      fullSyncRequired: false,
      recoveredHistory,
      ticketIds: [...ticketIds],
    };
  } catch (error) {
    await prisma.emailSyncCursor.update({
      where: { mailboxId },
      data: {
        lastAttemptAt: startedAt,
        lastError: safeErrorCategory(error),
        consecutiveFailureCount: { increment: 1 },
      },
    });
    throw error;
  }
}