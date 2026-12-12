import type { PrismaClient } from "../../generated/prisma/client";
import { mailboxIngestEnabled } from "../tickets/domain/mailbox-purpose";

import { getGmailAdapter } from "./adapter-factory";
import {
  hasGmailCredentials,
  type GmailMailboxRef,
} from "./credentials";
import { safeErrorCategory } from "./errors";
import { notifyMailboxUnhealthy } from "./stale-notify";
import { syncMailbox } from "./sync";
import type { GmailAdapter } from "./types";
import { nextCursorAfterWatch, watchRenewalDue } from "./watch";

const defaultFallbackAt = new Map<string, number>();

export async function maintainGmailMailboxes(
  prisma: PrismaClient,
  options: {
    now?: Date;
    getAdapter?: (mailbox: GmailMailboxRef) => GmailAdapter;
    shouldMaintain?: (address: string) => boolean;
    lastFallbackAt?: Map<string, number>;
    fallbackIntervalMs?: number;
  } = {},
) {
  const now = options.now ?? new Date();
  const getAdapter = options.getAdapter ?? getGmailAdapter;
  const shouldMaintain =
    options.shouldMaintain ??
    ((address: string) => hasGmailCredentials(address));
  const lastFallbackAt = options.lastFallbackAt ?? defaultFallbackAt;
  const fallbackIntervalMs =
    options.fallbackIntervalMs ??
    Number(process.env.GMAIL_FALLBACK_SYNC_MS ?? 60_000);

  const mailboxes = await prisma.emailMailbox.findMany({
    include: { cursor: true },
  });

  for (const mailbox of mailboxes) {
    if (!mailboxIngestEnabled(mailbox.address)) {
      continue;
    }
    if (!shouldMaintain(mailbox.address)) {
      process.stderr.write(
        `gmail_maintain_skipped mailbox=${mailbox.address} reason=missing_credentials\n`,
      );
      continue;
    }
    const adapter = getAdapter({
      id: mailbox.id,
      address: mailbox.address,
    });
    try {
      if (watchRenewalDue(mailbox.cursor?.watchExpiry ?? null, now)) {
        const watch = await adapter.renewWatch();
        const cursor = nextCursorAfterWatch({
          existingHistoryId: mailbox.cursor?.historyId ?? null,
          watch,
        });
        await prisma.emailSyncCursor.upsert({
          where: { mailboxId: mailbox.id },
          create: {
            mailboxId: mailbox.id,
            historyId: cursor.historyId,
            watchExpiry: cursor.watchExpiry,
          },
          update: {
            historyId: cursor.historyId,
            watchExpiry: cursor.watchExpiry,
          },
        });
      }

      const last = lastFallbackAt.get(mailbox.id) ?? 0;
      if (now.getTime() - last >= fallbackIntervalMs) {
        lastFallbackAt.set(mailbox.id, now.getTime());
        await syncMailbox(prisma, adapter, mailbox.id);
      }
    } catch (error) {
      const category = safeErrorCategory(error);
      process.stderr.write(
        `gmail_maintain_failed mailbox=${mailbox.id} error=${category}\n`,
      );
      await notifyMailboxUnhealthy(prisma, {
        mailboxId: mailbox.id,
        address: mailbox.address,
        lastError: category,
        lastSuccessfulSyncAt: mailbox.cursor?.lastSuccessfulSyncAt ?? null,
        now,
      });
    }
  }
}
