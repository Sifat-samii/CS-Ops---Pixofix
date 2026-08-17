import { registerJobHandlers, processQueuedEmailEvents } from "./lib/jobs/processors";

registerJobHandlers();

const intervalMs = Number(process.env.WORKER_POLL_MS ?? 5_000);

async function tick() {
  try {
    await processQueuedEmailEvents();
  } catch {
    process.stderr.write("worker_tick_failed\n");
  }
}

await tick();
setInterval(() => {
  void tick();
}, intervalMs);
