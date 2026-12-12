import { analyzeEmailResources, classifyEmailAttachment } from "../domain/email-resources";
import type { EmailAttachmentMetadata, EmailResourceSource, TicketEmailResources, TicketResourceFile, TicketResourceGroup, TicketResourceLink } from "../domain/email-resource-types";

export type ResourceAttachment = EmailAttachmentMetadata & {
  id: string;
  scanStatus: string;
  messageId?: string | null;
};

export type ResourceMessage = {
  id: string;
  direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
  delivery: "SENT" | "HELD";
  fromAddress: string;
  sentAt: Date | string;
  textBody: string;
  htmlBody?: string | null;
  attachments: ResourceAttachment[];
};

function fileView(file: ResourceAttachment, sources: EmailResourceSource[]): TicketResourceFile {
  return { id: file.id, fileName: file.fileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, scanStatus: file.scanStatus, sources };
}

/** All parsing stays server-side; the browser receives safe descriptors only. */
export function buildTicketEmailResources(input: {
  messages: ResourceMessage[];
  attachments: ResourceAttachment[];
}): TicketEmailResources {
  const result: TicketEmailResources = { client: { files: [], links: [] }, ours: { files: [], links: [] }, unverified: [] };
  const linksBySide = { client: new Map<string, TicketResourceLink>(), ours: new Map<string, TicketResourceLink>() };
  const messageIds = new Set(input.messages.map((message) => message.id));
  const representedFiles = new Set<string>();
  const ordered = [...input.messages].sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime() || a.id.localeCompare(b.id));

  for (const message of ordered) {
    for (const file of message.attachments) representedFiles.add(file.id);
    if (message.direction === "INTERNAL") continue;
    const side = message.direction === "INBOUND" ? "client" : "ours";
    const group: TicketResourceGroup = result[side];
    const source: EmailResourceSource = { messageId: message.id, fromAddress: message.fromAddress, sentAt: new Date(message.sentAt).toISOString(), delivery: message.delivery };
    const analysis = analyzeEmailResources(message);
    const partFiles = new Map<string, TicketResourceFile>();
    for (const file of message.attachments) {
      const kind = classifyEmailAttachment(file, analysis);
      if (kind === "DECORATIVE") continue;
      // An old email reference alone cannot identify its anonymous MIME images.
      // Preserve these for recovery without presenting unverified footer graphics.
      if (kind === "UNKNOWN" && file.mimeType.startsWith("image/") && !file.gmailPartId && !file.contentId) {
        result.unverified.push(fileView(file, []));
        continue;
      }
      const key = file.gmailPartId ? `${message.id}:${file.gmailPartId}` : file.id;
      const previous = partFiles.get(key);
      // Conflicting duplicate scan states stay blocked instead of preferring clean.
      if (!previous || (previous.scanStatus === "CLEAN" && file.scanStatus !== "CLEAN")) partFiles.set(key, fileView(file, [source]));
    }
    group.files.push(...partFiles.values());
    for (const link of analysis.links) {
      const existing = linksBySide[side].get(link.url);
      if (existing) existing.sources.push(source);
      else linksBySide[side].set(link.url, { ...link, id: `${side}:${link.url}`, sources: [source] });
    }
  }
  result.client.links = [...linksBySide.client.values()];
  result.ours.links = [...linksBySide.ours.values()];
  for (const file of input.attachments) {
    if (representedFiles.has(file.id) || (file.messageId && messageIds.has(file.messageId)) || file.emailResourceKind === "DECORATIVE") continue;
    result.unverified.push(fileView(file, []));
  }
  return result;
}
