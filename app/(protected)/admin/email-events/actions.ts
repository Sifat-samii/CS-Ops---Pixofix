"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "../../../../lib/auth/guards";
import { replayFailedEmailEvents } from "../../../../lib/jobs/processors";
import {
  getExcludedSenders,
  setExcludedSenders,
} from "../../../../lib/settings/excluded-senders";
import { getPrismaClient } from "../../../../lib/prisma";

export type EmailEventsActionState = {
  error?: string;
  success?: string;
};

export async function replayFailedEmailEventsAction(
  _previous: EmailEventsActionState = {},
  _formData?: FormData,
): Promise<EmailEventsActionState> {
  void _previous;
  void _formData;
  try {
    await requireRole(["ADMIN"]);
    const replayed = await replayFailedEmailEvents();
    revalidatePath("/admin/email-events");
    return {
      success:
        replayed === 0
          ? "No failed events were queued for replay."
          : `Queued ${replayed} failed event${replayed === 1 ? "" : "s"} for replay.`,
    };
  } catch {
    return {
      error: "Could not replay failed email events.",
    };
  }
}

export async function updateExcludedSendersAction(
  _previous: EmailEventsActionState,
  formData: FormData,
): Promise<EmailEventsActionState> {
  try {
    await requireRole(["ADMIN"]);
    const raw = String(formData.get("excludedSenders") ?? "");
    const senders = raw
      .split(/[\n,;]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    await setExcludedSenders(getPrismaClient(), senders);
    revalidatePath("/admin/email-events");
    return { success: "Excluded senders updated." };
  } catch {
    return {
      error: "Could not update excluded senders.",
    };
  }
}

export async function listEmailEventRows() {
  await requireRole(["ADMIN"]);
  const prisma = getPrismaClient();
  const [events, excludedSenders] = await Promise.all([
    prisma.emailEvent.findMany({
      where: {
        status: { in: ["FAILED", "NEEDS_FULL_SYNC", "PROCESSING", "QUEUED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        status: true,
        providerEventId: true,
        attemptCount: true,
        lastError: true,
        nextAttemptAt: true,
        createdAt: true,
        updatedAt: true,
        mailbox: {
          select: { address: true },
        },
      },
    }),
    getExcludedSenders(prisma),
  ]);
  return { events, excludedSenders };
}
