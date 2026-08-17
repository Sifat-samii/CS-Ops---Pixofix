import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../generated/prisma/client";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  type AntivirusScanner,
  type ObjectStore,
} from "../storage/types";

export function validateAttachmentMeta(input: {
  mimeType: string;
  sizeBytes: number;
}) {
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error("Attachment exceeds the allowed size");
  }
  if (
    !ALLOWED_ATTACHMENT_MIME_TYPES.includes(
      input.mimeType as (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number],
    )
  ) {
    throw new Error("Attachment type is not allowed");
  }
}

export async function ingestAttachment(
  prisma: PrismaClient,
  store: ObjectStore,
  scanner: AntivirusScanner,
  input: {
    ticketId: string;
    mailboxId: string;
    messageId?: string;
    fileName: string;
    mimeType: string;
    body: Buffer;
  },
) {
  validateAttachmentMeta({
    mimeType: input.mimeType,
    sizeBytes: input.body.byteLength,
  });
  const key = `${input.ticketId}/${randomUUID()}`;
  await store.put({
    bucket: "quarantine",
    key,
    body: input.body,
    mimeType: input.mimeType,
  });

  const scanStatus = await scanner.scan(input.body);
  if (scanStatus === "CLEAN") {
    await store.move({
      fromBucket: "quarantine",
      toBucket: "private",
      key,
    });
  }

  return prisma.attachment.create({
    data: {
      ticketId: input.ticketId,
      mailboxId: input.mailboxId,
      messageId: input.messageId,
      fileName: input.fileName.replace(/[^\w.\- ()]/g, "_"),
      mimeType: input.mimeType,
      sizeBytes: input.body.byteLength,
      scanStatus,
      objectKey: key,
    },
  });
}

export async function signedDownloadUrl(
  prisma: PrismaClient,
  store: ObjectStore,
  input: { attachmentId: string; requesterId: string; role: "ADMIN" | "CS_EXECUTIVE" },
) {
  const attachment = await prisma.attachment.findUniqueOrThrow({
    where: { id: input.attachmentId },
    include: { ticket: { include: { assignment: true } } },
  });
  if (attachment.scanStatus !== "CLEAN") {
    throw new Error("Attachment is not available for download");
  }
  if (
    input.role === "CS_EXECUTIVE" &&
    attachment.ticket.assignment?.assigneeId !== input.requesterId
  ) {
    throw new Error("Attachment is not available for download");
  }
  return store.signedUrl({
    bucket: "private",
    key: attachment.objectKey,
    expiresInSeconds: 60,
  });
}
