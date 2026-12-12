import type { PrismaClient } from "../../../generated/prisma/client";
import { getGmailAdapter } from "../../gmail/adapter-factory";
import { hasGmailCredentials } from "../../gmail/credentials";
import { isMailboxAuthError, safeErrorCategory } from "../../gmail/errors";
import { isOutboundEmailEnabled } from "../../gmail/outbound-gate";
import type { GmailAdapter, GmailAttachmentManifest } from "../../gmail/types";
import { analyzeEmailResources, classifyEmailAttachment } from "../domain/email-resources";
import type { EmailResourceKind } from "../domain/email-resource-types";

type ManifestReader = Pick<GmailAdapter, "getMessageManifest">;
type Mailbox = { id: string; address: string };
type Candidate = {
  messageId: string;
  metadata: GmailAttachmentManifest;
  kind: EmailResourceKind;
};

export type ResourceRepairReport = {
  processedTickets: number;
  updatedAttachments: number;
  unmatchedAttachments: number;
  unavailableMessages: number;
  errorCategories: Record<string, number>;
  nextCursor: string | null;
};

function defaultReader(mailbox: Mailbox): ManifestReader {
  if (!hasGmailCredentials(mailbox.address)) {
    throw Object.assign(new Error("Gmail credentials unavailable"), { name: "MissingGmailCredentials" });
  }
  return getGmailAdapter(mailbox);
}

function fileKey(file: { filename?: string; fileName?: string; mimeType: string; sizeBytes: number }): string {
  return JSON.stringify([(file.fileName ?? file.filename ?? "").replace(/[^\w.\- ()]/g, "_"), file.mimeType.toLowerCase(), file.sizeBytes]);
}

/** Metadata-only repair. Does not reingest messages, access file bytes, or send mail. */
export async function repairTicketEmailResources(
  prisma: PrismaClient,
  input: {
    apply?: boolean;
    ticketId?: string;
    afterId?: string;
    batchSize?: number;
    getAdapter?: (mailbox: Mailbox) => ManifestReader;
    onProgress?: (ticketId: string, report: ResourceRepairReport) => void;
  } = {},
): Promise<ResourceRepairReport> {
  if (isOutboundEmailEnabled()) throw new Error("Keep outbound email off before running resource repair");
  const batchSize = input.batchSize ?? 20;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) throw new Error("Batch size must be 1–100");
  const tickets = await prisma.ticket.findMany({
    where: { ...(input.ticketId ? { id: input.ticketId } : {}), ...(input.afterId ? { id: { ...(input.ticketId ? { equals: input.ticketId } : {}), gt: input.afterId } } : {}), attachments: { some: {} } },
    orderBy: { id: "asc" },
    take: batchSize + 1,
    select: { id: true, gmailThreadId: true, mailbox: { select: { id: true, address: true } }, attachments: true, messages: { where: { direction: { not: "INTERNAL" }, delivery: "SENT", gmailMessageId: { not: { startsWith: "held-" } } }, select: { id: true, gmailMessageId: true, direction: true } } },
  });
  const report: ResourceRepairReport = { processedTickets: 0, updatedAttachments: 0, unmatchedAttachments: 0, unavailableMessages: 0, errorCategories: {}, nextCursor: tickets.length > batchSize ? tickets[batchSize - 1]!.id : null };
  const blockedMailboxes = new Set<string>();
  const readers = new Map<string, ManifestReader | undefined>();
  for (const ticket of tickets.slice(0, batchSize)) {
    const byKey = new Map<string, Candidate[]>();
    const available = new Set<string>();
    if (!readers.has(ticket.mailbox.id)) {
      try { readers.set(ticket.mailbox.id, (input.getAdapter ?? defaultReader)(ticket.mailbox)); }
      catch (error) {
        readers.set(ticket.mailbox.id, undefined);
        const category = safeErrorCategory(error);
        report.errorCategories[category] = (report.errorCategories[category] ?? 0) + 1;
      }
    }
    const reader = readers.get(ticket.mailbox.id);
    let messageIndex = 0;
    await Promise.all(Array.from({ length: Math.min(4, ticket.messages.length) }, async () => {
      while (messageIndex < ticket.messages.length) {
        const message = ticket.messages[messageIndex++]!;
        if (!reader || blockedMailboxes.has(ticket.mailbox.id)) { report.unavailableMessages += 1; continue; }
        try {
          const manifest = await reader.getMessageManifest(message.gmailMessageId);
          if (manifest.id !== message.gmailMessageId || manifest.threadId !== ticket.gmailThreadId) throw Object.assign(new Error("Manifest identity mismatch"), { name: "ManifestMismatch" });
          available.add(message.id);
          const analysis = analyzeEmailResources({ textBody: manifest.textBody, htmlBody: manifest.htmlBody, direction: message.direction });
          for (const metadata of manifest.attachments) {
            const key = fileKey(metadata);
            const candidates = byKey.get(key) ?? [];
            candidates.push({ messageId: message.id, metadata, kind: classifyEmailAttachment({ ...metadata, fileName: metadata.filename }, analysis) });
            byKey.set(key, candidates);
          }
        } catch (error) {
          report.unavailableMessages += 1;
          const category = safeErrorCategory(error);
          report.errorCategories[category] = (report.errorCategories[category] ?? 0) + 1;
          if (isMailboxAuthError(error)) blockedMailboxes.add(ticket.mailbox.id);
        }
      }
    }));
    for (const attachment of ticket.attachments) {
      const candidates = (byKey.get(fileKey(attachment)) ?? []).filter((candidate) => !attachment.messageId || candidate.messageId === attachment.messageId);
      const complete = attachment.messageId ? available.has(attachment.messageId) : available.size === ticket.messages.length;
      if (!complete || candidates.length === 0) { if (!attachment.messageId && attachment.emailResourceKind !== "DECORATIVE") report.unmatchedAttachments += 1; continue; }
      const unique = candidates.length === 1 ? candidates[0] : undefined;
      if (!unique && !candidates.every((candidate) => candidate.kind === "DECORATIVE")) {
        if (!attachment.messageId) report.unmatchedAttachments += 1;
        continue;
      }
      const data = unique ? {
        messageId: unique.messageId,
        gmailPartId: unique.metadata.gmailPartId ?? null,
        contentId: unique.metadata.contentId ?? null,
        contentDisposition: unique.metadata.contentDisposition ?? null,
        emailResourceKind: unique.kind,
      } : { emailResourceKind: "DECORATIVE" as const };
      const changed = Object.entries(data).some(([key, value]) => attachment[key as keyof typeof attachment] !== value);
      if (changed) {
        report.updatedAttachments += 1;
        if (input.apply) await prisma.attachment.update({ where: { id: attachment.id }, data });
      }
    }
    report.processedTickets += 1;
    input.onProgress?.(ticket.id, { ...report });
  }
  return report;
}
