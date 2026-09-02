import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
} from "./types";

const allowedMimeTypes = new Set<string>(ALLOWED_ATTACHMENT_MIME_TYPES);

/** Shared upload policy for ticket and Messages attachments. */
export function validateAttachmentMeta(input: {
  mimeType: string;
  sizeBytes: number;
}): void {
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error("Attachment exceeds the allowed size");
  }
  if (!allowedMimeTypes.has(input.mimeType.trim().toLowerCase())) {
    throw new Error("Attachment type is not allowed");
  }
}

export function isInlineAttachmentPreview(mimeType: string): boolean {
  return mimeType === "image/png" || mimeType === "image/jpeg";
}
