import { afterEach, describe, expect, it } from "vitest";

import { isBullMQEnabled } from "../../lib/jobs/queue";
import { prepareQueueBackend } from "../../lib/jobs/queue-backend";

const originalRedisUrl = process.env.REDIS_URL;
const originalNodeEnv = process.env.NODE_ENV;

function restoreEnv() {
  const env = process.env as { REDIS_URL?: string; NODE_ENV?: string };
  if (originalRedisUrl === undefined) {
    delete env.REDIS_URL;
  } else {
    env.REDIS_URL = originalRedisUrl;
  }
  if (originalNodeEnv === undefined) {
    delete env.NODE_ENV;
  } else {
    env.NODE_ENV = originalNodeEnv;
  }
}

afterEach(() => {
  restoreEnv();
});

describe("prepareQueueBackend", () => {
  it("leaves in-memory queues when REDIS_URL is unset", async () => {
    delete (process.env as { REDIS_URL?: string }).REDIS_URL;
    await prepareQueueBackend();
    expect(isBullMQEnabled()).toBe(false);
  });

  it("falls back to in-memory queues when Redis is unreachable outside production", async () => {
    const env = process.env as { REDIS_URL?: string; NODE_ENV?: string };
    env.NODE_ENV = "test";
    env.REDIS_URL = "redis://127.0.0.1:1";
    await prepareQueueBackend();
    expect(process.env.REDIS_URL).toBeUndefined();
    expect(isBullMQEnabled()).toBe(false);
  });
});
