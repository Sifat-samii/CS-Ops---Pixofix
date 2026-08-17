import { describe, expect, it } from "vitest";

import { InMemoryQueue } from "../../lib/jobs/queue";

describe("in-memory job queue", () => {
  it("records dead letters when a handler fails", async () => {
    const queue = new InMemoryQueue<{ id: string }>();
    queue.subscribe(async () => {
      throw new Error("boom");
    });
    await expect(queue.enqueue({ id: "1" })).rejects.toThrow(/boom/);
    expect(queue.deadLetters).toHaveLength(1);
  });

  it("does not reject the caller when enqueueing in the background", async () => {
    const queue = new InMemoryQueue<{ id: string }>();
    queue.subscribe(async () => {
      throw new Error("boom");
    });
    queue.enqueueInBackground({ id: "2" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(queue.deadLetters).toHaveLength(1);
  });
});
