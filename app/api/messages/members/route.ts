import { NextResponse } from "next/server";

import { requireUser } from "../../../../lib/auth/guards";
import { MESSAGES_ERRORS } from "../../../../lib/messages/domain";
import { listConversationMembers } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const user = await requireUser();
  const conversationId = new URL(request.url).searchParams.get("conversationId") ?? "";
  if (!conversationId) {
    return NextResponse.json(
      { error: "conversationId is required." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const members = await listConversationMembers(getPrismaClient(), {
      actor: user,
      conversationId,
    });
    return NextResponse.json({ members }, { headers: NO_STORE });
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
