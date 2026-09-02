import type { PrismaClient } from "../../generated/prisma/client";
import { analyzeTicket } from "../ai/analyze-ticket";
import { getAiProvider } from "../ai/factory";
import { getGmailAdapter } from "../gmail/adapter-factory";
import { syncMailbox } from "../gmail/sync";
import { getPrismaClient } from "../prisma";
import {
  getAiInsightQueue,
  getGmailSyncQueue,
  isBullMQEnabled,
  registerQueueWorkers,
} from "./queue";

export async function processGmailSyncJob(payload: {
  mailboxId: string;
  providerEventId: string;
  historyId?: string;
}) {
  const prisma = getPrismaClient();
  const event = await prisma.emailEvent.findUnique({
    where: {
      mailboxId_providerEventId: {
        mailboxId: payload.mailboxId,
        providerEventId: payload.providerEventId,
      },
    },
    include: {
      mailbox: { select: { id: true, address: true } },
    },
  });
  if (event?.status === "PROCESSED") {
    return;
  }
  const claimed = await prisma.emailEvent.updateMany({
    where: {
      mailboxId: payload.mailboxId,
      providerEventId: payload.providerEventId,
      status: "QUEUED",
    },
    data: { status: "PROCESSING", nextAttemptAt: null },
  });
  if (claimed.count !== 1) {
    return;
  }

  try {
    const result = await syncMailbox(
      prisma,
      getGmailAdapter(
        event?.mailbox ??
          (await prisma.emailMailbox.findUniqueOrThrow({
            where: { id: payload.mailboxId },
            select: { id: true, address: true },
          })),
      ),
      payload.mailboxId,
    );
    await prisma.emailEvent.updateMany({
      where: {
        mailboxId: payload.mailboxId,
        providerEventId: payload.providerEventId,
      },
      data: {
        status: result.fullSyncRequired ? "NEEDS_FULL_SYNC" : "PROCESSED",
        lastError: null,
        nextAttemptAt: null,
      },
    });
    for (const ticketId of result.ticketIds) {
      await getAiInsightQueue().enqueue({ ticketId });
    }
  } catch (error) {
    const attemptCount = (event?.attemptCount ?? 0) + 1;
    const retryDelayMs = Math.min(
      15 * 60_000,
      5_000 * 2 ** Math.min(attemptCount - 1, 8),
    );
    await prisma.emailEvent.updateMany({
      where: {
        mailboxId: payload.mailboxId,
        providerEventId: payload.providerEventId,
      },
      data: {
        status: "QUEUED",
        attemptCount,
        lastError: error instanceof Error ? error.name : "UnknownError",
        nextAttemptAt: new Date(Date.now() + retryDelayMs),
      },
    });
    throw error;
  }
}

export async function processAiInsightJob(payload: {
  ticketId: string;
  force?: boolean;
}) {
  const prisma = getPrismaClient();
  const ticket = await prisma.ticket.findUnique({
    where: { id: payload.ticketId },
    select: { actionable: true },
  });
  if (!ticket?.actionable) {
    return;
  }
  if (!payload.force) {
    const existing = await prisma.aiInsight.findFirst({
      where: { ticketId: payload.ticketId },
    });
    if (existing) {
      return;
    }
  }
  await analyzeTicket(prisma, getAiProvider(), payload.ticketId);
}

let handlersRegistered = false;

export function registerJobHandlers(options: { enableWorkers?: boolean } = {}) {
  if (handlersRegistered) {
    return;
  }
  handlersRegistered = true;
  if (isBullMQEnabled() && !options.enableWorkers) {
    return;
  }
  registerQueueWorkers({
    gmailSync: processGmailSyncJob,
    aiInsight: processAiInsightJob,
  });
}

export async function replayFailedEmailEvents() {
  const prisma = getPrismaClient();
  const failed = await prisma.emailEvent.findMany({
    where: { status: { in: ["FAILED", "NEEDS_FULL_SYNC"] } },
    take: 50,
    orderBy: { createdAt: "asc" },
  });
  for (const event of failed) {
    await prisma.emailEvent.update({
      where: { id: event.id },
      data: {
        status: "QUEUED",
        attemptCount: 0,
        lastError: null,
        nextAttemptAt: null,
      },
    });
    await getGmailSyncQueue().enqueue({
      mailboxId: event.mailboxId,
      providerEventId: event.providerEventId,
      historyId: event.historyId ?? undefined,
    });
  }
  return failed.length;
}

export async function recoverStaleEmailEvents(
  prisma: PrismaClient,
  options: { now?: Date; leaseMs?: number } = {},
) {
  const now = options.now ?? new Date();
  const leaseMs = options.leaseMs ?? 5 * 60_000;
  return prisma.emailEvent.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lte: new Date(now.getTime() - leaseMs) },
    },
    data: {
      status: "QUEUED",
      nextAttemptAt: null,
      lastError: "WorkerLeaseExpired",
    },
  });
}

export async function processQueuedEmailEvents() {
  const prisma = getPrismaClient();
  await recoverStaleEmailEvents(prisma);
  const queued = await prisma.emailEvent.findMany({
    where: {
      status: "QUEUED",
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    },
    take: 25,
    orderBy: { createdAt: "asc" },
  });
  for (const event of queued) {
    await processGmailSyncJob({
      mailboxId: event.mailboxId,
      providerEventId: event.providerEventId,
      historyId: event.historyId ?? undefined,
    });
  }
  return queued.length;
}
