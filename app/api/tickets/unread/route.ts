import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listUnreadInboundByTicketIds } from "../../../../lib/tickets/server/ticket-service";

export async function GET(request: Request) {
  const actor = await requireUser();
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const unread = await listUnreadInboundByTicketIds(getPrismaClient(), {
    actor,
    ticketIds: ids,
  });
  return NextResponse.json(
    { unread },
    { headers: { "Cache-Control": "no-store" } },
  );
}
