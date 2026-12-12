import { NextResponse } from "next/server";

import { hasGmailCredentials } from "../../../lib/gmail/credentials";
import { isOutboundEmailEnabled } from "../../../lib/gmail/outbound-gate";
import { watchExpiryAgeHours } from "../../../lib/gmail/watch";
import { readWorkerHeartbeat } from "../../../lib/health/worker-heartbeat";
import { isBullMQEnabled } from "../../../lib/jobs/queue";
import { getPrismaClient } from "../../../lib/prisma";

export async function GET() {
  const checks = {
    app: "ok",
    database: "unknown",
    ai: "degraded",
    queues: { bullmqEnabled: isBullMQEnabled() },
    outboundEmail: isOutboundEmailEnabled() ? "enabled" : "disabled",
    workerLastTickAt: null as string | null,
    gmail: [] as Array<{
      address: string;
      credentialsConfigured: boolean;
      watchExpiry: string | null;
      watchAgeHours: number | null;
      lastSuccessfulSyncAt: string | null;
      lastAttemptAt: string | null;
      lastError: string | null;
      consecutiveFailureCount: number;
    }>,
    emailEvents: {} as Record<string, number>,
  };

  try {
    checks.workerLastTickAt = await readWorkerHeartbeat(getPrismaClient());
  } catch {
    checks.workerLastTickAt = null;
  }

  try {
    await getPrismaClient().$queryRaw`SELECT 1`;
    checks.database = "ok";
  } catch {
    checks.database = "error";
  }

  try {
    const response = await fetch(
      `${process.env.OLLAMA_URL ?? "http://127.0.0.1:11434"}/api/tags`,
      { signal: AbortSignal.timeout(750) },
    );
    checks.ai = response.ok ? "ok" : "degraded";
  } catch {
    checks.ai = "degraded";
  }

  try {
    const now = new Date();
    const [mailboxes, eventCounts] = await Promise.all([
      getPrismaClient().emailMailbox.findMany({
        include: { cursor: true },
        orderBy: { address: "asc" },
      }),
      getPrismaClient().emailEvent.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);
    checks.gmail = mailboxes.map((mailbox) => ({
      address: mailbox.address,
      credentialsConfigured: hasGmailCredentials(mailbox.address),
      watchExpiry: mailbox.cursor?.watchExpiry?.toISOString() ?? null,
      watchAgeHours: watchExpiryAgeHours(
        mailbox.cursor?.watchExpiry ?? null,
        now,
      ),
      lastSuccessfulSyncAt:
        mailbox.cursor?.lastSuccessfulSyncAt?.toISOString() ?? null,
      lastAttemptAt: mailbox.cursor?.lastAttemptAt?.toISOString() ?? null,
      lastError: mailbox.cursor?.lastError ?? null,
      consecutiveFailureCount: mailbox.cursor?.consecutiveFailureCount ?? 0,
    }));
    checks.emailEvents = Object.fromEntries(
      eventCounts.map((row) => [row.status, row._count._all]),
    );
  } catch {
    checks.gmail = [];
  }

  const ready = checks.database === "ok";
  return NextResponse.json(
    { ready, checks },
    { status: ready ? 200 : 503 },
  );
}
