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
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  const lockedUntil = new Date(now.getTime() + WINDOW_MS);

  // A single PostgreSQL upsert serializes concurrent failures for this key.
  // A read followed by an ORM upsert can lose increments under concurrency.
  await prisma.$executeRaw`
    INSERT INTO "LoginThrottle"
      ("key", "failedAttempts", "windowStartedAt", "lockedUntil", "updatedAt")
    VALUES (${key}, 1, ${now}, NULL, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "failedAttempts" = CASE
        WHEN "LoginThrottle"."windowStartedAt" <= ${windowStart} THEN 1
        ELSE "LoginThrottle"."failedAttempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "LoginThrottle"."windowStartedAt" <= ${windowStart} THEN ${now}
        ELSE "LoginThrottle"."windowStartedAt"
      END,
      "lockedUntil" = CASE
        WHEN "LoginThrottle"."windowStartedAt" <= ${windowStart} THEN NULL
        WHEN "LoginThrottle"."failedAttempts" + 1 >= ${MAX_FAILURES}
          THEN ${lockedUntil}
        ELSE "LoginThrottle"."lockedUntil"
      END,
      "updatedAt" = ${now}
  `;
}

export async function clearLoginFailures(
  prisma: PrismaClient,
  key: string,
): Promise<void> {
  await prisma.loginThrottle.deleteMany({ where: { key } });
}
