import type { GmailAttachmentManifest, GmailMessage, GmailMessageManifest } from "./types";

export type GmailApiHeader = {
  name?: string | null;
  value?: string | null;
};

export type GmailApiPart = {
  partId?: string | null;
  mimeType?: string | null;
  filename?: string | null;
  headers?: GmailApiHeader[] | null;
  body?: {
    data?: string | null;
    size?: number | null;
    attachmentId?: string | null;
  } | null;
  parts?: GmailApiPart[] | null;
};

export type GmailApiMessage = {
  id?: string | null;
  threadId?: string | null;
  internalDate?: string | null;
  payload?: GmailApiPart | null;
};

function header(
  headers: GmailApiHeader[] | null | undefined,
  name: string,
): string {
  const match = headers?.find(
    (item) => item.name?.toLowerCase() === name.toLowerCase(),
  );
  return match?.value?.trim() ?? "";
}

function decodeBody(data: string | null | undefined): Buffer {
  if (!data) {
    return Buffer.alloc(0);
  }
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function parseFrom(value: string): { name?: string; email: string } {
  const angle = value.match(/^(.*)<([^>]+)>\s*$/);
  if (!angle) {
    return { email: value.trim() };
  }
  const name = (angle[1] ?? "").trim().replace(/^["']|["']$/g, "");
  const email = (angle[2] ?? "").trim();
  return name ? { name, email } : { email };
}

function parseAddressList(value: string): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(",")
    .map((part) => parseFrom(part.trim()).email)
    .filter(Boolean);
}

function walkParts(part: GmailApiPart | null | undefined, path = "0"): Array<{ part: GmailApiPart; path: string }> {
  if (!part) {
    return [];
  }
  if (part.parts?.length) {
    return part.parts.flatMap((child, index) => walkParts(child, `${path}.${index}`));
  }
  return [{ part, path }];
}

export function isGmailApiAttachmentPart(part: GmailApiPart): boolean {
  return Boolean(part.filename?.trim()) ||
    header(part.headers, "Content-Disposition").split(";")[0]?.trim().toLowerCase() === "attachment" ||
    Boolean(part.mimeType?.startsWith("image/") &&
      (header(part.headers, "Content-ID") || header(part.headers, "Content-Disposition").toLowerCase().startsWith("inline")));
}

function attachmentManifest(part: GmailApiPart, path: string): GmailAttachmentManifest {
  const mimeType = part.mimeType ?? "application/octet-stream";
  const extension = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" } as Record<string, string>)[mimeType] ?? "bin";
  // The MIME tree path stays stable even when Gmail omits its partId.
  const gmailPartId = part.partId?.trim() || path;
  const contentId = header(part.headers, "Content-ID").replace(/[<>\s]/g, "") || undefined;
  const contentDisposition = header(part.headers, "Content-Disposition").split(";")[0]?.trim().toLowerCase() || undefined;
  const encoded = part.body?.data?.replace(/=+$/, "") ?? "";
  return {
    filename: part.filename?.trim() || `part-${gmailPartId}.${extension}`,
    mimeType,
    sizeBytes: part.body?.size ?? Math.floor(encoded.length * 3 / 4),
    gmailPartId,
    contentId,
    contentDisposition,
  };
}

export function parseGmailApiMessageManifest(message: GmailApiMessage): GmailMessageManifest {
  const payload = message.payload ?? {};
  const headers = payload.headers ?? [];
  const parts = walkParts(payload);
  const textPart = parts.find(({ part }) => part.mimeType === "text/plain" && !isGmailApiAttachmentPart(part))?.part;
  const htmlPart = parts.find(({ part }) => part.mimeType === "text/html" && !isGmailApiAttachmentPart(part))?.part;
  const attachments = parts
    .filter(({ part }) => isGmailApiAttachmentPart(part))
    .map(({ part, path }) => attachmentManifest(part, path));

  const textBody = textPart
    ? decodeBody(textPart.body?.data).toString("utf8")
    : payload.mimeType === "text/plain"
      ? decodeBody(payload.body?.data).toString("utf8")
      : "";
  const htmlBody = htmlPart
    ? decodeBody(htmlPart.body?.data).toString("utf8")
    : payload.mimeType === "text/html"
      ? decodeBody(payload.body?.data).toString("utf8")
      : undefined;

  const sentAtMs = Number(message.internalDate ?? "");
  const inReplyTo = header(headers, "In-Reply-To") || undefined;
  const references = header(headers, "References") || undefined;

  return {
    id: message.id ?? "",
    threadId: message.threadId ?? "",
    subject: header(headers, "Subject"),
    from: parseFrom(header(headers, "From") || "unknown@unknown"),
    to: parseAddressList(header(headers, "To")),
    cc: parseAddressList(header(headers, "Cc")),
    textBody,
    htmlBody: htmlBody || undefined,
    inReplyTo,
    references,
    sentAt: Number.isFinite(sentAtMs) ? new Date(sentAtMs) : new Date(0),
    attachments,
  };
}

export function parseGmailApiMessage(message: GmailApiMessage): GmailMessage {
  const manifest = parseGmailApiMessageManifest(message);
  return {
    ...manifest,
    attachments: walkParts(message.payload)
      .filter(({ part }) => isGmailApiAttachmentPart(part) && Boolean(part.body?.data))
      .map(({ part, path }) => ({ ...attachmentManifest(part, path), data: decodeBody(part.body?.data) })),
  };
}
