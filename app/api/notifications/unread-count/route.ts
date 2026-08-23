import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { unreadNotificationCount } from "../../../../lib/notifications/server/notification-service";
import { getPrismaClient } from "../../../../lib/prisma";

export async function GET() {
  const user = await requireUser();
  const count = await unreadNotificationCount(getPrismaClient(), user.id);
  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } },
  );
}
