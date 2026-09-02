import { NextResponse } from "next/server";

import { requireUser } from "../../../../../lib/auth/guards";
import { MESSAGES_ERRORS } from "../../../../../lib/messages/domain";
import { loadMessageAttachment } from "../../../../../lib/messages/server/attachments";
import { getObjectStore } from "../../../../../lib/storage/factory";
import { getPrismaClient } from "../../../../../lib/prisma";
import { isInlineAttachmentPreview } from "../../../../../lib/storage/attachment-policy";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(
  request: Request,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const user = await requireUser();
  const { attachmentId } = await context.params;
  const download = new URL(request.url).searchParams.get("download") === "1";

  try {
    const { attachment, body } = await loadMessageAttachment(
      getPrismaClient(),
      getObjectStore(),
      { actor: user, attachmentId },
    );
    const safeName = attachment.fileName.replace(/[^\w.\- ()]/g, "_");
    const serveAsDownload =
      download || !isInlineAttachmentPreview(attachment.mimeType);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        ...NO_STORE,
        "Content-Type": attachment.mimeType,
        "Content-Length": String(body.byteLength),
        "Content-Disposition": serveAsDownload
          ? `attachment; filename="${safeName}"`
          : `inline; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "The request could not be completed.";
    if (message === MESSAGES_ERRORS.NOT_MEMBER) {
      return NextResponse.json({ error: message }, { status: 404, headers: NO_STORE });
    }
    if (message === MESSAGES_ERRORS.DOWNLOAD) {
      return NextResponse.json({ error: message }, { status: 403, headers: NO_STORE });
    }
    return NextResponse.json(
      { error: "The request could not be completed." },
      { status: 500, headers: NO_STORE },
    );
  }
}
