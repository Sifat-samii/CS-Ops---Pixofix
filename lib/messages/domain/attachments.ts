import { MAX_ATTACHMENT_BYTES } from "../../storage/types";

export function messageAttachmentUrl(attachmentId: string, download = false) {
  const base = `/api/messages/attachments/${attachmentId}`;
  return download ? `${base}?download=1` : base;
}

const EXTENSION_MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  pdf: "application/pdf",
  txt: "text/plain",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  json: "application/json",
  xml: "application/xml",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
};

export function normalizeAttachmentMimeType(fileName: string, mimeType: string) {
  const trimmed = mimeType.trim().toLowerCase();
  if (trimmed === "image/jpg" || trimmed === "image/pjpeg") {
    return "image/jpeg";
  }
  if (trimmed === "image/x-png") {
    return "image/png";
  }
  if (trimmed.length > 0 && trimmed !== "application/octet-stream") {
    return trimmed;
  }

  const extension = fileName.trim().toLowerCase().split(".").pop() ?? "";
  return EXTENSION_MIME_TYPES[extension] ?? "application/octet-stream";
}

export function validateMessageAttachmentMeta(input: { sizeBytes: number }) {
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error("Attachment exceeds the allowed size");
  }
}

export function isImageAttachmentMimeType(mimeType: string, fileName?: string) {
  const normalized = fileName
    ? normalizeAttachmentMimeType(fileName, mimeType)
    : mimeType.trim().toLowerCase();
  if (normalized === "image/svg+xml") {
    return false;
  }
  return normalized.startsWith("image/");
}
