import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { unreadCount } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";

export async function GET() {
  const user = await requireUser();
  const count = await unreadCount(getPrismaClient(), { actor: user });
  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } },
  );
}
