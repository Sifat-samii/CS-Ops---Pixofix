import { NextResponse } from "next/server";

import {
  authenticateGmailPush,
  decodePubSubData,
} from "../../../../lib/gmail/verify-push";
import { registerJobHandlers } from "../../../../lib/jobs/processors";
import { gmailSyncQueue } from "../../../../lib/jobs/queue";
import { getPrismaClient } from "../../../../lib/prisma";
import { mailboxIngestEnabled } from "../../../../lib/tickets/domain/mailbox-purpose";

registerJobHandlers();

export async function POST(request: Request) {
  const audience = process.env.GMAIL_PUSH_AUDIENCE;
  if (!audience) {
    return NextResponse.json({ error: "misconfigured" }, { status: 503 });
  }

  const expectedServiceAccountEmail =
    process.env.GMAIL_PUSH_SERVICE_ACCOUNT_EMAIL;
  if (process.env.NODE_ENV === "production" && !expectedServiceAccountEmail) {
    return NextResponse.json({ error: "misconfigured" }, { status: 503 });
  }

  const verified = await authenticateGmailPush({
    authorizationHeader: request.headers.get("authorization") ?? undefined,
    expectedAudience: audience,
    expectedIssuer: process.env.GMAIL_PUSH_ISSUER,
    expectedServiceAccountEmail,
  });
  if (!verified.ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { message?: { data?: unknown; messageId?: unknown } };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }
  const messageId = body.message?.messageId;
  const data = body.message?.data;
  if (
    typeof messageId !== "string" ||
    messageId.length === 0 ||
    messageId.length > 256 ||
    typeof data !== "string" ||
    data.length === 0 ||
    data.length > 64 * 1024
  ) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  const decoded = decodePubSubData(data);
  const prisma = getPrismaClient();
  const mailbox = decoded.emailAddress
    ? await prisma.emailMailbox.findUnique({
        where: { address: decoded.emailAddress },
      })
    : null;
  if (!mailbox || !mailboxIngestEnabled(mailbox.address)) {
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
