import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../generated/prisma/client";
import {
  type AntivirusScanner,
  type ObjectStore,
} from "../storage/types";
import { validateAttachmentMeta } from "../storage/attachment-policy";
import { TICKET_ATTACHMENT_ERRORS, ticketAttachmentUrl } from "../tickets/domain/attachments";
import type { EmailResourceKind } from "../tickets/domain/email-resource-types";
import {
  getTicketForUser,
  isUnavailableTicketError,
} from "../tickets/server/ticket-service";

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
    gmailPartId?: string | null;
    contentId?: string | null;
    contentDisposition?: string | null;
    emailResourceKind?: EmailResourceKind;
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
      gmailPartId: input.gmailPartId,
      contentId: input.contentId,
      contentDisposition: input.contentDisposition,
      emailResourceKind: input.emailResourceKind ?? "FILE",
      sizeBytes: input.body.byteLength,
      scanStatus,
      objectKey: key,
    },
  });
}

export async function loadTicketAttachment(
  prisma: PrismaClient,
  store: ObjectStore,
  input: {
    attachmentId: string;
    actor: { id: string; role: "ADMIN" | "CS_EXECUTIVE" };
  },
) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: input.attachmentId },
    select: {
      id: true,
      ticketId: true,
      fileName: true,
      mimeType: true,
      objectKey: true,
      scanStatus: true,
    },
  });
  if (!attachment) {
    throw new Error(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);
  }
  try {
    await getTicketForUser(prisma, attachment.ticketId, input.actor);
  } catch (error) {
    if (isUnavailableTicketError(error)) {
      throw new Error(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);
    }
    throw error;
  }
  if (attachment.scanStatus !== "CLEAN") {
    throw new Error(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);
  }
  const body = await store.get({
    bucket: "private",
    key: attachment.objectKey,
  });
  if (!body) {
    throw new Error(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);
  }
  return {
    attachment: {
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      objectKey: attachment.objectKey,
    },
    body,
  };
}

export async function signedDownloadUrl(
  prisma: PrismaClient,
  store: ObjectStore,
  input: { attachmentId: string; requesterId: string; role: "ADMIN" | "CS_EXECUTIVE" },
) {
  await loadTicketAttachment(prisma, store, {
    attachmentId: input.attachmentId,
    actor: { id: input.requesterId, role: input.role },
  });
  return ticketAttachmentUrl(input.attachmentId);
}
