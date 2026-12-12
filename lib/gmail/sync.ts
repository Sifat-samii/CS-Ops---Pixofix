import type { PrismaClient } from "../../generated/prisma/client";
import { getAntivirusScanner } from "../antivirus/factory";
import { ingestAttachment } from "../attachments/pipeline";
import { getObjectStore } from "../storage/factory";
import { isMailboxOutbound } from "../tickets/domain/mailbox-direction";
import { mailboxIngestEnabled } from "../tickets/domain/mailbox-purpose";
import { analyzeEmailResources, classifyEmailAttachment } from "../tickets/domain/email-resources";
import {
  ingestInboundEmail,
  InboundEmailSkippedError,
  ingestMailboxAuthoredMessage,
} from "../tickets/server/ticket-service";
import {
  isMissingGmailMessage,
  safeErrorCategory,
} from "./errors";
import { notifyMailboxUnhealthy } from "./stale-notify";
import type { GmailAdapter, GmailHistoryRecord } from "./types";

export async function enqueueGmailIngestRetry(
  prisma: PrismaClient,
  input: {
    mailboxId: string;
    gmailMessageId: string;
    gmailThreadId: string;
    error: unknown;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const lastError = safeErrorCategory(input.error);
  await prisma.gmailIngestRetry.upsert({
    where: {
      mailboxId_gmailMessageId: {
        mailboxId: input.mailboxId,
        gmailMessageId: input.gmailMessageId,
      },
    },
    create: {
      mailboxId: input.mailboxId,
      gmailMessageId: input.gmailMessageId,
      gmailThreadId: input.gmailThreadId,
      status: "QUEUED",
      attemptCount: 0,
      lastError,
      nextAttemptAt: now,
    },
    update: {
      lastError,
      status: "QUEUED",
    },
  });
}

export const HISTORY_RECONCILE_OVERLAP_MS = 24 * 60 * 60 * 1000;
export const GMAIL_SYNC_RECORD_CHUNK = 50;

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

async function persistGmailAttachments(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    mailboxId: string;
    gmailMessageId: string;
    message: Awaited<ReturnType<GmailAdapter["getMessage"]>>;
    direction: "INBOUND" | "OUTBOUND";
  },
): Promise<void> {
  if (input.message.attachments.length === 0) {
    return;
  }
  const ticketMessage = await prisma.ticketMessage.findUnique({
    where: {
      ticketId_gmailMessageId: {
        ticketId: input.ticketId,
        gmailMessageId: input.gmailMessageId,
      },
    },
    select: { id: true },
  });
  if (!ticketMessage) {
    return;
  }

  const analysis = analyzeEmailResources({
    textBody: input.message.textBody,
    htmlBody: input.message.htmlBody,
    direction: input.direction,
  });
  for (const attachment of input.message.attachments) {
    const metadata = {
      gmailPartId: attachment.gmailPartId,
      contentId: attachment.contentId,
      contentDisposition: attachment.contentDisposition,
      emailResourceKind: classifyEmailAttachment({
        ...attachment,
        fileName: attachment.filename,
      }, analysis),
    };
    try {
      await ingestAttachment(prisma, getObjectStore(), getAntivirusScanner(), {
        ticketId: input.ticketId,
        mailboxId: input.mailboxId,
        messageId: ticketMessage.id,
        fileName: attachment.filename,
        mimeType: attachment.mimeType,
        body: attachment.data,
        ...metadata,
      });
    } catch {
      await prisma.attachment.create({
        data: {
          ticketId: input.ticketId,
          mailboxId: input.mailboxId,
          messageId: ticketMessage.id,
          fileName: attachment.filename.replace(/[^\w.\- ()]/g, "_"),
          mimeType: attachment.mimeType,
          sizeBytes: attachment.data.byteLength,
          ...metadata,
          scanStatus: "FAILED",
          objectKey: `rejected/${input.ticketId}/${attachment.filename}`,
        },
      });
    }
  }
}

export async function ingestRecord(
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
    if (ingested.messageCreated && ingested.ticket) {
      await persistGmailAttachments(prisma, {
        ticketId: ingested.ticket.id,
        mailboxId: mailbox.id,
        gmailMessageId: message.id,
        message,
        direction: "OUTBOUND",
      });
    }
    return {
      ticketIds: ingested.ticket?.actionable ? [ingested.ticket.id] : [],
      skippedMissing: false,
    };
  }

  try {
    const ingested = await ingestInboundEmail(prisma, payload);
    if (ingested.messageCreated) {
      await persistGmailAttachments(prisma, {
        ticketId: ingested.ticket.id,
        mailboxId: mailbox.id,
        gmailMessageId: message.id,
        message,
        direction: "INBOUND",
      });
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

async function handledMessageIds(
  prisma: PrismaClient,
  mailboxId: string,
  messageIds: string[],
): Promise<Set<string>> {
  const handled = new Set<string>();
  if (messageIds.length === 0) {
    return handled;
  }
  const [ingested, retries] = await Promise.all([
    prisma.ticketMessage.findMany({
      where: {
        gmailMessageId: { in: messageIds },
        ticket: { mailboxId },
      },
      select: { gmailMessageId: true },
    }),
    prisma.gmailIngestRetry.findMany({
      where: { mailboxId, gmailMessageId: { in: messageIds } },
      select: { gmailMessageId: true },
    }),
  ]);
  for (const row of ingested) {
    handled.add(row.gmailMessageId);
  }
  for (const row of retries) {
    handled.add(row.gmailMessageId);
  }
  return handled;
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
  if (!mailboxIngestEnabled(mailbox.address)) {
    return {
      processed: 0,
      skippedMissing: 0,
      recoveredHistory: false,
      ticketIds: [] as string[],
      remaining: 0,
    };
  }
  const startHistoryId = mailbox.cursor?.historyId ?? "0";
  const recovering = (mailbox.cursor?.consecutiveFailureCount ?? 0) > 0;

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

    const historyMovedWithoutAdds =
      !history.requiresFullSync &&
      history.records.length === 0 &&
      history.latestHistoryId !== startHistoryId;

    if (history.requiresFullSync || recovering || historyMovedWithoutAdds) {
      if (history.requiresFullSync) {
        const watch = await adapter.renewWatch();
        latestHistoryId = watch.historyId;
        watchExpiry = watch.expiration;
      }
      const lastSuccessfulSyncAt =
        mailbox.cursor?.lastSuccessfulSyncAt ??
        mailbox.cursor?.updatedAt ??
        startedAt;
      const reconcileSince = new Date(
        lastSuccessfulSyncAt.getTime() - HISTORY_RECONCILE_OVERLAP_MS,
      );
      records = await adapter.listMessagesSince(reconcileSince);
      recoveredHistory = true;
    }

    const unique = uniqueRecords(records);
    const alreadyHandled = await handledMessageIds(
      prisma,
      mailboxId,
      unique.map((record) => record.messageId),
    );
    const pending = unique.filter(
      (record) => !alreadyHandled.has(record.messageId),
    );
    const chunk = pending.slice(0, GMAIL_SYNC_RECORD_CHUNK);

    let processed = 0;
    let skippedMissing = 0;
    const ticketIds = new Set<string>();

    for (const record of chunk) {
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
        await enqueueGmailIngestRetry(prisma, {
          mailboxId,
          gmailMessageId: record.messageId,
          gmailThreadId: record.threadId,
          error,
          now: startedAt,
        });
      }
    }

    const remaining = pending.length - chunk.length;
    if (remaining > 0) {
      await prisma.emailSyncCursor.update({
        where: { mailboxId },
        data: {
          lastAttemptAt: startedAt,
          lastError: null,
          consecutiveFailureCount: Math.max(
            mailbox.cursor?.consecutiveFailureCount ?? 0,
            recoveredHistory ? 1 : 0,
          ),
          watchExpiry,
        },
      });
      return {
        processed,
        skippedMissing,
        recoveredHistory,
        ticketIds: [...ticketIds],
        remaining,
      };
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
      recoveredHistory,
      ticketIds: [...ticketIds],
      remaining: 0,
    };
  } catch (error) {
    const lastError = safeErrorCategory(error);
    await prisma.emailSyncCursor.update({
      where: { mailboxId },
      data: {
        lastAttemptAt: startedAt,
        lastError,
        consecutiveFailureCount: { increment: 1 },
      },
    });
    await notifyMailboxUnhealthy(prisma, {
      mailboxId,
      address: mailbox.address,
      lastError,
      lastSuccessfulSyncAt: mailbox.cursor?.lastSuccessfulSyncAt ?? null,
      now: startedAt,
    });
    throw error;
  }
}
