import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { listRecentNotifications } from "../../../../lib/notifications/server/notification-service";
import { getPrismaClient } from "../../../../lib/prisma";

export async function GET() {
  const user = await requireUser();
  const notifications = await listRecentNotifications(getPrismaClient(), user.id);
  return NextResponse.json({
    notifications: notifications.map((notification) => ({
      ...notification,
      createdAt: notification.createdAt.toISOString(),
      readAt: notification.readAt?.toISOString() ?? null,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}