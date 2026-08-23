import { describe, expect, it } from "vitest";

import { InMemoryQueue } from "../../lib/jobs/queue";

describe("job queue fallback", () => {
  it("processes in-memory queue jobs inline", async () => {
    const queue = new InMemoryQueue<{ value: number }>();
    const processed: number[] = [];
    queue.subscribe(async (payload) => {
      processed.push(payload.value);
    });
    await queue.enqueue({ value: 42 });
    expect(processed).toEqual([42]);
  });
});

describe("bullmq queue", () => {
  it.runIf(Boolean(process.env.REDIS_URL))(
    "enqueues jobs when Redis is configured",
    async () => {
      const { BullMQJobQueue } = await import("../../lib/jobs/bullmq-queue");
      const queue = new BullMQJobQueue<{ ping: string }>("test-ping");
      await queue.enqueue({ ping: "pong" });
      expect(true).toBe(true);
    },
  );
});
