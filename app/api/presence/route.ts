import { NextResponse } from "next/server";

import { auth } from "../../../auth";
import { listPresenceStatuses } from "../../../lib/presence/server/presence-service";
import { getPrismaClient } from "../../../lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const statuses = await listPresenceStatuses(getPrismaClient());
  return NextResponse.json(
    { statuses },
    { headers: { "Cache-Control": "no-store" } },
  );
}
