import { registerJobHandlers, processQueuedEmailEvents } from "./lib/jobs/processors";
import { getPrismaClient } from "./lib/prisma";
import { processSlaBreaches } from "./lib/tickets/server/sla-worker";

registerJobHandlers();

const intervalMs = Number(process.env.WORKER_POLL_MS ?? 5_000);
const slaIntervalMs = Number(process.env.WORKER_SLA_POLL_MS ?? 5 * 60_000);

let lastSlaRunAt = 0;

async function tick() {
  try {
    await processQueuedEmailEvents();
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
}

await tick();
setInterval(() => {
  void tick();
}, intervalMs);
