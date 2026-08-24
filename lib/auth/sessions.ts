import type { Prisma, PrismaClient } from "../../generated/prisma/client";

export const AUTH_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

type Db = PrismaClient | Prisma.TransactionClient;

export type AuthSessionSnapshot = {
  lastActiveAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

export function isAuthSessionActive(
  session: { expiresAt: Date; revokedAt: Date | null },
  now: Date,
): boolean {
  return session.revokedAt === null && session.expiresAt > now;
}

export function summarizeAuthSessions(
  sessions: AuthSessionSnapshot[],
  now: Date = new Date(),
): { activeCount: number; lastActiveAt: Date | null } {
  let activeCount = 0;
  let lastActiveAt: Date | null = null;
  for (const session of sessions) {
    if (isAuthSessionActive(session, now)) {
      activeCount += 1;
    }
    if (!lastActiveAt || session.lastActiveAt > lastActiveAt) {
      lastActiveAt = session.lastActiveAt;
    }
  }
  return { activeCount, lastActiveAt };
}

export async function createAuthSession(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<{ id: string }> {
  const session = await db.userSession.create({
    data: {
      userId,
      lastActiveAt: now,
      expiresAt: new Date(now.getTime() + AUTH_SESSION_MAX_AGE_SECONDS * 1000),
    },
    select: { id: true },
  });
  return session;
}

export async function touchAuthSession(
  db: Db,
  sessionId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const result = await db.userSession.updateMany({
    where: {
      id: sessionId,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      lastActiveAt: now,
      expiresAt: new Date(now.getTime() + AUTH_SESSION_MAX_AGE_SECONDS * 1000),
    },
  });
  return result.count === 1;
}

export type ActiveAuthIdentity = {
  id: string;
  employeeId: string;
  name: string;
  designation: string;
  role: "ADMIN" | "CS_EXECUTIVE";
  mustChangePassword: boolean;
};

/** Refreshes activity and returns the current account identity atomically. */
export async function refreshAuthSession(
  db: PrismaClient,
  sessionId: string,
  now: Date = new Date(),
): Promise<ActiveAuthIdentity | null> {
  return db.$transaction(async (transaction) => {
    const session = await transaction.userSession.findFirst({
      where: {
        id: sessionId,
        revokedAt: null,
        expiresAt: { gt: now },
        user: { accountStatus: "ACTIVE" },
      },
      select: {
        user: {
          select: {
            id: true,
            employeeId: true,
            name: true,
            designation: true,
            role: true,
            mustChangePassword: true,
          },
        },
      },
    });
    if (!session) {
      return null;
    }
    const touched = await transaction.userSession.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        lastActiveAt: now,
        expiresAt: new Date(
          now.getTime() + AUTH_SESSION_MAX_AGE_SECONDS * 1000,
        ),
      },
    });
    return touched.count === 1 ? session.user : null;
  });
}

export async function revokeAuthSession(
  db: Db,
  sessionId: string,
  now: Date = new Date(),
): Promise<void> {
  await db.userSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: now },
  });
}

export async function revokeAllAuthSessions(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  await db.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now },
  });
}

export async function revokeOtherAuthSessions(
  db: Db,
  userId: string,
  currentSessionId: string,
  now: Date = new Date(),
): Promise<void> {
  await db.userSession.updateMany({
    where: {
      userId,
      id: { not: currentSessionId },
      revokedAt: null,
    },
    data: { revokedAt: now },
  });
}
