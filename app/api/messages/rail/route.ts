import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { toRailView } from "../../../../lib/messages/server/presenters";
import { listRail } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";

export async function GET() {
  const user = await requireUser();
  const rail = await listRail(getPrismaClient(), { actor: user });
  return NextResponse.json(rail.map(toRailView), {
    headers: { "Cache-Control": "no-store" },
  });
}
