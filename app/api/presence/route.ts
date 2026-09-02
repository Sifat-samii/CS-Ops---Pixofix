import { NextResponse } from "next/server";

import { auth } from "../../../auth";
import type { AppRole } from "../../../lib/auth/authorization";
import { listPresenceStatuses } from "../../../lib/presence/server/presence-service";
import { getPrismaClient } from "../../../lib/prisma";
import type { PresenceState } from "../../../lib/tickets/domain/presence";
import { ticketPresenceView } from "../../../lib/tickets/domain/presence";
import {
  heartbeatTicketPresence,
  listTicketPresence,
} from "../../../lib/tickets/server/presence";

function actorFromSession(user: {
  id: string;
  role: AppRole;
}) {
  return { id: user.id, role: user.role };
}

export async function GET(request: Request) {
  const session = await auth();
  if (
    !session?.user?.id ||
    !session.user.role ||
    !session.user.sessionValid ||
    session.user.mustChangePassword
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ticketId = new URL(request.url).searchParams.get("ticketId")?.trim();
  if (ticketId) {
    const rows = await listTicketPresence(getPrismaClient(), {
      ticketId,
      actor: actorFromSession({
        id: session.user.id,
        role: session.user.role,
      }),
    });
    return NextResponse.json(ticketPresenceView(rows), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const statuses = await listPresenceStatuses(getPrismaClient());
  return NextResponse.json(
    { statuses },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await auth();
  if (
    !session?.user?.id ||
    !session.user.role ||
    !session.user.sessionValid ||
    session.user.mustChangePassword
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("ticketId" in body) ||
    typeof body.ticketId !== "string" ||
    !body.ticketId.trim()
  ) {
    return NextResponse.json({ error: "ticketId is required" }, { status: 400 });
  }

  const stateRaw =
    "state" in body && typeof body.state === "string" ? body.state : "VIEWING";
  if (stateRaw !== "VIEWING" && stateRaw !== "REPLYING") {
    return NextResponse.json({ error: "Invalid presence state" }, { status: 400 });
  }
  const state = stateRaw as PresenceState;

  try {
    await heartbeatTicketPresence(getPrismaClient(), {
      ticketId: body.ticketId.trim(),
      actor: actorFromSession({
        id: session.user.id,
        role: session.user.role,
      }),
      state,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update presence." },
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
