import type { PrismaClient } from "../../generated/prisma/client";
import { PORTAL_MAILBOX_ADDRESS_LIST } from "../tickets/domain/mailbox-purpose";

import { getGmailAdapter } from "./adapter-factory";
import { safeErrorCategory } from "./errors";
import { notifyIngestRetryDead } from "./stale-notify";
import { ingestRecord } from "./sync";

export { enqueueGmailIngestRetry } from "./sync";

export const GMAIL_INGEST_RETRY_MAX_ATTEMPTS = 8;
export const GMAIL_INGEST_RETRY_BATCH = 25;

function nextRetryAt(attemptCount: number, now: Date): Date {
  const delayMs = Math.min(15 * 60_000, 5_000 * 2 ** Math.min(attemptCount - 1, 8));
  return new Date(now.getTime() + delayMs);
}

export async function processGmailIngestRetries(
  prisma: PrismaClient,
  options: {
    getAdapter?: typeof getGmailAdapter;
  } = {},
) {
  const getAdapter = options.getAdapter ?? getGmailAdapter;
  const now = new Date();
  const due = await prisma.gmailIngestRetry.findMany({
    where: {
      status: "QUEUED",
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
      mailbox: { address: { notIn: [...PORTAL_MAILBOX_ADDRESS_LIST] } },
    },
    take: GMAIL_INGEST_RETRY_BATCH,
    orderBy: { createdAt: "asc" },
    include: { mailbox: { select: { id: true, address: true } } },
  });

  for (const row of due) {
    const adapter = getAdapter({
      id: row.mailbox.id,
      address: row.mailbox.address,
    });
    try {
      await ingestRecord(prisma, adapter, row.mailbox, {
        messageId: row.gmailMessageId,
        threadId: row.gmailThreadId,
      });
      await prisma.gmailIngestRetry.delete({ where: { id: row.id } });
    } catch (error) {
      const attemptCount = row.attemptCount + 1;
      const lastError = safeErrorCategory(error);
      if (attemptCount >= GMAIL_INGEST_RETRY_MAX_ATTEMPTS) {
        await prisma.gmailIngestRetry.update({
          where: { id: row.id },
          data: {
            status: "DEAD",
            attemptCount,
            lastError,
            nextAttemptAt: null,
          },
        });
        await notifyIngestRetryDead(prisma, {
          mailboxId: row.mailboxId,
          address: row.mailbox.address,
          gmailMessageId: row.gmailMessageId,
          lastError,
          now,
        });
        continue;
      }
      await prisma.gmailIngestRetry.update({
        where: { id: row.id },
        data: {
          attemptCount,
          lastError,
          nextAttemptAt: nextRetryAt(attemptCount, now),
        },
      });
    }
  }

  return due.length;
}
