import { createHmac } from "node:crypto";

import type { PrismaClient } from "../../generated/prisma/client";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export function loginThrottleKey(
  normalizedEmployeeId: string,
  secret: string,
): string {
  if (secret.length < 32) {
    throw new Error("AUTH_RATE_LIMIT_SECRET must be at least 32 characters");
  }
  return createHmac("sha256", secret)
    .update(normalizedEmployeeId)
    .digest("hex");
}

export async function isLoginAllowed(
  prisma: PrismaClient,
  key: string,
  now: Date,
): Promise<boolean> {
  const throttle = await prisma.loginThrottle.findUnique({ where: { key } });
  if (!throttle) {
    return true;
  }
  if (throttle.lockedUntil && throttle.lockedUntil > now) {
    return false;
  }
  if (now.getTime() - throttle.windowStartedAt.getTime() >= WINDOW_MS) {
    await prisma.loginThrottle.deleteMany({ where: { key } });
  }
  return true;
}

export async function recordLoginFailure(
  prisma: PrismaClient,
  key: string,
  now: Date,
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const throttle = await transaction.loginThrottle.findUnique({
      where: { key },
    });
    const windowExpired =
      !throttle ||
      now.getTime() - throttle.windowStartedAt.getTime() >= WINDOW_MS;
    const failedAttempts = windowExpired ? 1 : throttle.failedAttempts + 1;

    await transaction.loginThrottle.upsert({
      where: { key },
      create: {
        key,
        failedAttempts,
        windowStartedAt: now,
        lockedUntil:
          failedAttempts >= MAX_FAILURES
            ? new Date(now.getTime() + WINDOW_MS)
            : null,
      },
      update: {
        failedAttempts,
        windowStartedAt: windowExpired ? now : throttle.windowStartedAt,
        lockedUntil:
          failedAttempts >= MAX_FAILURES
            ? new Date(now.getTime() + WINDOW_MS)
            : (throttle?.lockedUntil ?? null),
      },
    });
  });
}

export async function clearLoginFailures(
  prisma: PrismaClient,
  key: string,
): Promise<void> {
  await prisma.loginThrottle.deleteMany({ where: { key } });
}
