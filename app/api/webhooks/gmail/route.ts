import { NextResponse } from "next/server";

import {
  decodePubSubData,
  verifyPubSubOidc,
} from "../../../../lib/gmail/verify-push";
import { registerJobHandlers } from "../../../../lib/jobs/processors";
import { gmailSyncQueue } from "../../../../lib/jobs/queue";
import { getPrismaClient } from "../../../../lib/prisma";

registerJobHandlers();

export async function POST(request: Request) {
  const audience = process.env.GMAIL_PUSH_AUDIENCE;
  if (!audience) {
    return NextResponse.json({ error: "misconfigured" }, { status: 503 });
  }

  const verified = verifyPubSubOidc({
    authorizationHeader: request.headers.get("authorization") ?? undefined,
    expectedAudience: audience,
    expectedIssuer: process.env.GMAIL_PUSH_ISSUER,
  });
  if (!verified.ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    message?: { data?: string; messageId?: string };
  };
  const messageId = body.message?.messageId;
  if (!messageId || !body.message?.data) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  const decoded = decodePubSubData(body.message.data);
  const prisma = getPrismaClient();
  const mailbox = decoded.emailAddress
    ? await prisma.emailMailbox.findUnique({
        where: { address: decoded.emailAddress },
      })
    : null;
  if (!mailbox) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  await prisma.emailEvent.upsert({
    where: {
      mailboxId_providerEventId: {
        mailboxId: mailbox.id,
        providerEventId: messageId,
      },
    },
    create: {
      mailboxId: mailbox.id,
      providerEventId: messageId,
      historyId: decoded.historyId,
      status: "QUEUED",
    },
    update: {},
  });

  gmailSyncQueue.enqueueInBackground({
    mailboxId: mailbox.id,
    providerEventId: messageId,
    historyId: decoded.historyId,
  });
  return NextResponse.json({ ok: true });
}
