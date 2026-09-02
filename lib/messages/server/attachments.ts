import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../../generated/prisma/client";
import type { AntivirusScanner, ObjectStore } from "../../storage/types";
import {
  MESSAGES_ERRORS,
  messageAttachmentUrl,
  normalizeAttachmentMimeType,
  validateMessageAttachmentMeta,
} from "../domain";

export type StagedConversationFile = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  objectKey: string;
  scanStatus: "CLEAN" | "INFECTED" | "FAILED";
};

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^\w.\- ()]/g, "_");
}

export async function scanConversationFiles(
  scanner: AntivirusScanner,
  files: Array<{ fileName: string; mimeType: string; body: Buffer }>,
): Promise<Array<"CLEAN" | "INFECTED" | "FAILED">> {
  for (const file of files) {
    validateMessageAttachmentMeta({
      mimeType: file.mimeType,
      sizeBytes: file.body.byteLength,
    });
  }
  const results: Array<"CLEAN" | "INFECTED" | "FAILED"> = [];
  for (const file of files) {
    results.push(await scanner.scan(file.body));
  }
  return results;
}

export async function storeCleanConversationFile(
  store: ObjectStore,
  input: {
    conversationId: string;
    fileName: string;
    mimeType: string;
    body: Buffer;
  },
): Promise<StagedConversationFile> {
  const objectKey = `messages/${input.conversationId}/${randomUUID()}`;
  await store.put({
    bucket: "quarantine",
    key: objectKey,
    body: input.body,
    mimeType: input.mimeType,
  });
  await store.move({
    fromBucket: "quarantine",
    toBucket: "private",
    key: objectKey,
  });
  return {
    fileName: sanitizeFileName(input.fileName),
    mimeType: normalizeAttachmentMimeType(input.fileName, input.mimeType),
    sizeBytes: input.body.byteLength,
    objectKey,
    scanStatus: "CLEAN",
  };
}

export async function ingestConversationAttachment(
  prisma: PrismaClient,
  store: ObjectStore,
  scanner: AntivirusScanner,
  input: {
    conversationId: string;
    messageId: string;
    fileName: string;
    mimeType: string;
    body: Buffer;
  },
) {
  validateMessageAttachmentMeta({
    mimeType: input.mimeType,
    sizeBytes: input.body.byteLength,
  });
  const objectKey = `messages/${input.conversationId}/${randomUUID()}`;
  await store.put({
    bucket: "quarantine",
    key: objectKey,
    body: input.body,
    mimeType: input.mimeType,
  });
  const scanStatus = await scanner.scan(input.body);
  if (scanStatus === "CLEAN") {
    await store.move({
      fromBucket: "quarantine",
      toBucket: "private",
      key: objectKey,
    });
  }
  return prisma.conversationAttachment.create({
    data: {
      messageId: input.messageId,
      fileName: sanitizeFileName(input.fileName),
      mimeType: normalizeAttachmentMimeType(input.fileName, input.mimeType),
      sizeBytes: input.body.byteLength,
      scanStatus,
      objectKey,
    },
  });
}

export { messageAttachmentUrl } from "../domain/attachments";

export async function loadMessageAttachment(
  prisma: PrismaClient,
  store: ObjectStore,
  input: {
    actor: { id: string; role: "ADMIN" | "CS_EXECUTIVE" };
    attachmentId: string;
  },
) {
  const attachment = await prisma.conversationAttachment.findUnique({
    where: { id: input.attachmentId },
    include: { message: true },
  });
  if (!attachment) {
    throw new Error(MESSAGES_ERRORS.NOT_MEMBER);
  }
  const member = await prisma.conversationMember.findUnique({
    where: {
      conversationId_userId: {
        conversationId: attachment.message.conversationId,
        userId: input.actor.id,
      },
    },
  });
  if (!member) {
    throw new Error(MESSAGES_ERRORS.NOT_MEMBER);
  }
  if (attachment.scanStatus !== "CLEAN") {
    throw new Error(MESSAGES_ERRORS.DOWNLOAD);
  }
  const body = await store.get({
    bucket: "private",
    key: attachment.objectKey,
  });
  if (!body) {
    throw new Error(MESSAGES_ERRORS.DOWNLOAD);
  }
  return { attachment, body };
}

export async function signedMessageDownloadUrl(
  prisma: PrismaClient,
  _store: ObjectStore,
  input: {
    actor: { id: string; role: "ADMIN" | "CS_EXECUTIVE" };
    attachmentId: string;
  },
): Promise<string> {
  await loadMessageAttachment(prisma, _store, input);
  return messageAttachmentUrl(input.attachmentId);
}
