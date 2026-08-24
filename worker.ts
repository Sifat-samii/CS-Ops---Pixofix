import { registerJobHandlers, processQueuedEmailEvents } from "./lib/jobs/processors";
import { isBullMQEnabled } from "./lib/jobs/queue";
import { maintainGmailMailboxes } from "./lib/gmail/maintain";
import { recordWorkerHeartbeat } from "./lib/health/worker-heartbeat";
import { getPrismaClient } from "./lib/prisma";
import { processSlaBreaches } from "./lib/tickets/server/sla-worker";

registerJobHandlers({ enableWorkers: true });

const intervalMs = Number(process.env.WORKER_POLL_MS ?? 5_000);
const slaIntervalMs = Number(process.env.WORKER_SLA_POLL_MS ?? 5 * 60_000);
const gmailMaintainIntervalMs = Number(
  process.env.GMAIL_MAINTAIN_POLL_MS ?? 60_000,
);

let lastSlaRunAt = 0;
let lastGmailMaintainAt = 0;

async function tick() {
  try {
    if (!isBullMQEnabled()) {
      await processQueuedEmailEvents();
    }
  } catch {
    process.stderr.write("worker_tick_failed\n");
  }

  const now = Date.now();
  if (now - lastSlaRunAt >= slaIntervalMs) {
    lastSlaRunAt = now;
    try {
      await processSlaBreaches(getPrismaClient());
    } catch {
      process.stderr.write("worker_sla_tick_failed\n");
    }
  }

  if (now - lastGmailMaintainAt >= gmailMaintainIntervalMs) {
    lastGmailMaintainAt = now;
    try {
      await maintainGmailMailboxes(getPrismaClient());
    } catch {
      process.stderr.write("worker_gmail_maintain_failed\n");
    }
  }

  try {
    await recordWorkerHeartbeat(getPrismaClient(), new Date(now));
  } catch {
    process.stderr.write("worker_heartbeat_failed\n");
  }
}

await tick();
setInterval(() => {
  void tick();
}, intervalMs);
