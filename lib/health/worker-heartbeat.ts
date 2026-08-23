import type { PrismaClient } from "../../generated/prisma/client";

export const WORKER_HEARTBEAT_KEY = "worker.lastTickAt";

export async function recordWorkerHeartbeat(
  prisma: PrismaClient,
  at: Date = new Date(),
): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: WORKER_HEARTBEAT_KEY },
    create: { key: WORKER_HEARTBEAT_KEY, value: at.toISOString() },
    update: { value: at.toISOString() },
  });
}

export async function readWorkerHeartbeat(
  prisma: PrismaClient,
): Promise<string | null> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: WORKER_HEARTBEAT_KEY },
    select: { value: true },
  });
  return typeof row?.value === "string" && !Number.isNaN(Date.parse(row.value))
    ? row.value
    : null;
}
