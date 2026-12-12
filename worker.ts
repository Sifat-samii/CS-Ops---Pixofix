import { registerJobHandlers, processQueuedEmailEvents } from "./lib/jobs/processors";
import { maintainGmailMailboxes } from "./lib/gmail/maintain";
import { processGmailIngestRetries } from "./lib/gmail/ingest-retry";
import { recordWorkerHeartbeat } from "./lib/health/worker-heartbeat";
import { prepareQueueBackend } from "./lib/jobs/queue-backend";
import { getPrismaClient } from "./lib/prisma";
import { processSlaBreaches } from "./lib/tickets/server/sla-worker";
import { closeResolvedTickets } from "./lib/tickets/server/auto-close-worker";
import { reconcileShiftBoundaries } from "./lib/attendance/server/shift-boundary-service";

await prepareQueueBackend();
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
    await recordWorkerHeartbeat(getPrismaClient(), new Date());
  } catch {
    process.stderr.write("worker_heartbeat_failed\n");
  }

  try {
    await processQueuedEmailEvents();
  } catch {
    process.stderr.write("worker_tick_failed\n");
  }

  try {
    await reconcileShiftBoundaries(getPrismaClient());
  } catch {
    process.stderr.write("worker_shift_boundary_failed\n");
  }

  const now = Date.now();
  if (now - lastSlaRunAt >= slaIntervalMs) {
    lastSlaRunAt = now;
    try {
      await processSlaBreaches(getPrismaClient());
      await closeResolvedTickets(getPrismaClient());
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
    await processGmailIngestRetries(getPrismaClient());
  } catch {
    process.stderr.write("worker_gmail_retry_failed\n");
  }

  try {
    await recordWorkerHeartbeat(getPrismaClient(), new Date());
  } catch {
    process.stderr.write("worker_heartbeat_failed\n");
  }
}

async function loop() {
  await tick();
  setTimeout(() => void loop(), intervalMs);
}

await loop();
