import { Queue, Worker, type ConnectionOptions } from "bullmq";

import type { JobHandler } from "./queue";

const workers = new Map<string, Worker>();

function connectionOptions(): ConnectionOptions {
  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("REDIS_URL is required for BullMQ queues");
  }
  return {
    url,
    maxRetriesPerRequest: null,
    lazyConnect: true,
  };
}

export class BullMQJobQueue<T extends Record<string, unknown>> {
  private queue: Queue | undefined;

  constructor(private readonly name: string) {}

  private getQueue() {
    if (!this.queue) {
      this.queue = new Queue(this.name, { connection: connectionOptions() });
    }
    return this.queue;
  }

  async enqueue(payload: T) {
    await this.getQueue().add("job", payload, {
      attempts: 5,
      backoff: { type: "exponential", delay: 5_000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    });
  }

  enqueueInBackground(payload: T) {
    void this.enqueue(payload).catch(() => undefined);
  }

  registerWorker(handler: JobHandler<T>) {
    if (workers.has(this.name)) {
      return workers.get(this.name)!;
    }
    const worker = new Worker(
      this.name,
      async (job) => {
        await handler(job.data as T);
      },
      { connection: connectionOptions() },
    );
    worker.on("failed", (_job, error) => {
      process.stderr.write(
        `bullmq_job_failed queue=${this.name} error=${error.name}\n`,
      );
    });
    worker.on("error", (error) => {
      process.stderr.write(
        `bullmq_worker_error queue=${this.name} error=${error.name}\n`,
      );
    });
    workers.set(this.name, worker);
    return worker;
  }
}

export async function closeBullMQWorkers() {
  await Promise.all([...workers.values()].map((worker) => worker.close()));
  workers.clear();
}
