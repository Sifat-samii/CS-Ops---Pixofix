import type { GmailMessage } from "./types";

export type GmailApiHeader = {
  name?: string | null;
  value?: string | null;
};

export type GmailApiPart = {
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

function walkParts(part: GmailApiPart | null | undefined): GmailApiPart[] {
  if (!part) {
    return [];
  }
  if (part.parts?.length) {
    return part.parts.flatMap((child) => walkParts(child));
  }
  return [part];
}

export function parseGmailApiMessage(message: GmailApiMessage): GmailMessage {
  const payload = message.payload ?? {};
  const headers = payload.headers ?? [];
  const parts = walkParts(payload);
  const textPart = parts.find((part) => part.mimeType === "text/plain");
  const htmlPart = parts.find((part) => part.mimeType === "text/html");
  const attachments = parts
    .filter((part) => Boolean(part.filename?.trim()) && part.body?.data)
    .map((part) => {
      const data = decodeBody(part.body?.data);
      return {
        filename: part.filename!.trim(),
        mimeType: part.mimeType ?? "application/octet-stream",
        sizeBytes: part.body?.size ?? data.byteLength,
        data,
      };
    });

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
