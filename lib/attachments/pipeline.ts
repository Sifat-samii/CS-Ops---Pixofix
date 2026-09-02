import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../generated/prisma/client";
import {
  type AntivirusScanner,
  type ObjectStore,
} from "../storage/types";
import { validateAttachmentMeta } from "../storage/attachment-policy";

export { validateAttachmentMeta } from "../storage/attachment-policy";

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
    include: {
      ticket: {
        include: {
          assignment: true,
          followers: { select: { userId: true } },
        },
      },
    },
  });
  if (attachment.scanStatus !== "CLEAN") {
    throw new Error("Attachment is not available for download");
  }
  if (input.role === "CS_EXECUTIVE") {
    const isAssignee =
      attachment.ticket.assignment?.assigneeId === input.requesterId;
    const isFollower = attachment.ticket.followers.some(
      (follower) => follower.userId === input.requesterId,
    );
    if (!isAssignee && !isFollower) {
      throw new Error("Attachment is not available for download");
    }
  }
  return store.signedUrl({
    bucket: "private",
    key: attachment.objectKey,
    expiresInSeconds: 60,
  });
}
