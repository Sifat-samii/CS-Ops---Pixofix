import type { PrismaClient } from "../../generated/prisma/client";

import { notifyUser } from "../notifications/server/notification-service";

export const GMAIL_MAILBOX_STALE_MS = 5 * 60 * 1000;

export async function notifyMailboxUnhealthy(
  prisma: PrismaClient,
  input: {
    mailboxId: string;
    address: string;
    lastError: string;
    lastSuccessfulSyncAt: Date | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const stale =
    !input.lastSuccessfulSyncAt ||
    now.getTime() - input.lastSuccessfulSyncAt.getTime() >= GMAIL_MAILBOX_STALE_MS;
  const shouldNotify = input.lastError === "InvalidGrant" || stale;
  if (!shouldNotify) {
    return;
  }

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", accountStatus: "ACTIVE" },
    select: { id: true },
  });
  const title =
    input.lastError === "InvalidGrant"
      ? "Mailbox needs re-auth"
      : "Mailbox sync is stale";
  const body = `${input.address}: ${input.lastError}. Run pnpm gmail:auth on the office server.`;
  for (const admin of admins) {
    await notifyUser(prisma, {
      userId: admin.id,
      title,
      body,
      type: "SYSTEM",
      dedupeKey: `gmail-stale:${input.mailboxId}`,
      now,
    });
  }
}

export async function notifyIngestRetryDead(
  prisma: PrismaClient,
  input: {
    mailboxId: string;
    address: string;
    gmailMessageId: string;
    lastError: string;
    now?: Date;
  },
) {
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", accountStatus: "ACTIVE" },
    select: { id: true },
  });
  for (const admin of admins) {
    await notifyUser(prisma, {
      userId: admin.id,
      title: "Gmail message failed ingest",
      body: `${input.address}: message ${input.gmailMessageId} is dead-lettered (${input.lastError}).`,
      type: "SYSTEM",
      dedupeKey: `gmail-retry-dead:${input.mailboxId}:${input.gmailMessageId}`,
      now: input.now,
    });
  }
}
