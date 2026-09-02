import type { PrismaClient } from "../../generated/prisma/client";

import type { GmailAdapter } from "./types";
import { nextCursorAfterWatch } from "./watch";

export function parseGmailAuthPurpose(
  argv: string[],
): "CLIENT" | "PORTAL" {
  const purpose = argv
    .slice(2)
    .find((arg) => !arg.startsWith("-"))
    ?.toLowerCase();
  if (purpose === "client") {
    return "CLIENT";
  }
  if (purpose === "portal") {
    return "PORTAL";
  }
  throw new Error("Usage: pnpm gmail:auth client or portal");
}

export async function connectMailbox(
  prisma: PrismaClient,
  input: {
    address: string;
    googleUserId: string;
    adapter: GmailAdapter;
  },
): Promise<{ mailboxId: string; historyId: string; watchExpiry: Date }> {
  const mailbox = await prisma.emailMailbox.upsert({
    where: { address: input.address.trim().toLowerCase() },
    create: {
      address: input.address.trim().toLowerCase(),
      googleUserId: input.googleUserId,
    },
    update: { googleUserId: input.googleUserId },
  });
  const watch = await input.adapter.renewWatch();
  const cursor = nextCursorAfterWatch({
    existingHistoryId: null,
    watch,
  });
  await prisma.emailSyncCursor.upsert({
    where: { mailboxId: mailbox.id },
    create: {
      mailboxId: mailbox.id,
      historyId: cursor.historyId,
      watchExpiry: cursor.watchExpiry,
      lastSuccessfulSyncAt: new Date(),
      lastAttemptAt: new Date(),
    },
    update: {
      historyId: cursor.historyId,
      watchExpiry: cursor.watchExpiry,
      lastSuccessfulSyncAt: new Date(),
      lastAttemptAt: new Date(),
      lastError: null,
      consecutiveFailureCount: 0,
    },
  });
  return {
    mailboxId: mailbox.id,
    historyId: cursor.historyId,
    watchExpiry: cursor.watchExpiry,
  };
}
