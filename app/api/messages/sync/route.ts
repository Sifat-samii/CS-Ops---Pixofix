import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { MESSAGES_ERRORS } from "../../../../lib/messages/domain";
import { toSyncView } from "../../../../lib/messages/server/presenters";
import { syncConversation } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const user = await requireUser();
  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversationId") ?? "";
  const afterUpdatedAtRaw = url.searchParams.get("afterUpdatedAt") ?? "";
  const afterId = url.searchParams.get("afterId") ?? "";
  if (!conversationId || !afterUpdatedAtRaw) {
    return NextResponse.json(
      { error: "conversationId and afterUpdatedAt are required." },
      { status: 400, headers: NO_STORE },
    );
  }
  const afterUpdatedAt = new Date(afterUpdatedAtRaw);
  if (Number.isNaN(afterUpdatedAt.getTime())) {
    return NextResponse.json(
      { error: "conversationId and afterUpdatedAt are required." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const payload = await syncConversation(getPrismaClient(), {
      actor: user,
      conversationId,
      afterUpdatedAt,
      afterId,
    });
    return NextResponse.json(toSyncView(payload, user.id), {
      headers: NO_STORE,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "The request could not be completed.";
    if (message === MESSAGES_ERRORS.NOT_MEMBER) {
      return NextResponse.json(
        { error: message },
        { status: 404, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "The request could not be completed." },
      { status: 500, headers: NO_STORE },
    );
  }
}
