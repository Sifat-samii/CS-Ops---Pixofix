import type { NotificationType, Prisma, PrismaClient } from "../../../generated/prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function notifyUser(
  db: Db,
  input: {
    userId: string;
    ticketId?: string | null;
    title: string;
    body: string;
    type?: NotificationType;
    dedupeKey?: string | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const dedupeKey = input.dedupeKey?.trim() || null;

  if (dedupeKey) {
    const existing = await db.notification.findUnique({
      where: { dedupeKey },
    });
    if (existing) {
      const ageMs = now.getTime() - existing.createdAt.getTime();
      if (ageMs < DEDUPE_WINDOW_MS) {
        return existing;
      }
      await db.notification.delete({ where: { id: existing.id } });
    }
  }

  return db.notification.create({
    data: {
      userId: input.userId,
      ticketId: input.ticketId ?? null,
      title: input.title,
      body: input.body,
      type: input.type ?? "SYSTEM",
      dedupeKey,
    },
  });
}

export async function listNotifications(
  db: Db,
  userId: string,
  options: { unreadOnly?: boolean } = {},
) {
  return db.notification.findMany({
    where: {
      userId,
      ...(options.unreadOnly ? { readAt: null } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listRecentNotifications(
  db: Db,
  userId: string,
  take = 6,
) {
  return db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
  });
}
export async function unreadNotificationCount(db: Db, userId: string) {
  return db.notification.count({
    where: { userId, readAt: null },
  });
}

export async function markNotificationRead(
  db: Db,
  input: { userId: string; notificationId: string },
) {
  const notification = await db.notification.findFirst({
    where: { id: input.notificationId, userId: input.userId },
  });
  if (!notification) {
    throw new Error("Notification not found.");
  }
  if (notification.readAt) {
    return notification;
  }
  return db.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() },
  });
}
