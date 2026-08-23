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
  });
  if (event?.status === "PROCESSED") {
    return;
  }

  try {
    const result = await syncMailbox(
      prisma,
      getGmailAdapter(payload.mailboxId),
      payload.mailboxId,
    );
    await prisma.emailEvent.updateMany({
      where: {
        mailboxId: payload.mailboxId,
        providerEventId: payload.providerEventId,
      },
      data: { status: result.fullSyncRequired ? "NEEDS_FULL_SYNC" : "PROCESSED" },
    });
    for (const ticketId of result.ticketIds) {
      await getAiInsightQueue().enqueue({ ticketId });
    }
  } catch (error) {
    await prisma.emailEvent.updateMany({
      where: {
        mailboxId: payload.mailboxId,
        providerEventId: payload.providerEventId,
      },
      data: { status: "FAILED" },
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
      data: { status: "QUEUED" },
    });
    await getGmailSyncQueue().enqueue({
      mailboxId: event.mailboxId,
      providerEventId: event.providerEventId,
      historyId: event.historyId ?? undefined,
    });
  }
  return failed.length;
}

export async function processQueuedEmailEvents() {
  const prisma = getPrismaClient();
  const queued = await prisma.emailEvent.findMany({
    where: { status: "QUEUED" },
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
