import { Redis } from "ioredis";

export async function prepareQueueBackend(): Promise<void> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    return;
  }

  const redis = new Redis(url, {
    connectTimeout: 1_500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  redis.on("error", () => undefined);

  try {
    await redis.connect();
    await redis.ping();
  } catch {
    if (process.env.NODE_ENV === "production") {
      throw new Error("REDIS_URL is set but Redis is unreachable");
    }
    delete process.env.REDIS_URL;
    process.stderr.write("bullmq_disabled reason=redis_unavailable\n");
  } finally {
    redis.disconnect();
  }
}
