import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../../generated/prisma/client";
import { getAntivirusScanner } from "../../antivirus/factory";
import { ingestAttachment, validateAttachmentMeta } from "../../attachments/pipeline";
import { getGmailAdapter } from "../../gmail/adapter-factory";
import { isOutboundEmailEnabled } from "../../gmail/outbound-gate";
import type { GmailAdapter } from "../../gmail/types";
import { messageBodyToHtml } from "../../messages/domain/formatting";
import { getObjectStore } from "../../storage/factory";
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  type AntivirusScanner,
  type ObjectStore,
} from "../../storage/types";
import { normalizeConversationCc } from "../domain/conversation-cc";
import { assertHumanInitiatedClientReply } from "../domain/outbound-policy";
import { appendReplySignature } from "../domain/reply-signature";
import type { TicketStatus } from "../domain/status";
import {
  getTicketForUser,
  recordAgentReply,
  actorMayWorkTicket,
  type TicketActor,
} from "./ticket-service";

export type TicketReplyAdapterFactory = (mailbox: {
  id: string;
  address: string;
}) => GmailAdapter;

export type TicketReplyAttachment = {
  fileName: string;
  mimeType: string;
  body: Buffer;
};

/**
 * The complete human-reply workflow. Authorization is deliberately performed
 * before the external Gmail side effect, and persistence retries never resend.
 * While outbound email is off the reply is stored as HELD and Gmail is never
 * constructed or called.
 */
export async function sendTicketReply(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    textBody: string;
    ccAddresses?: string[];
    afterStatus?: TicketStatus;
    attachments?: TicketReplyAttachment[];
    getAdapter?: TicketReplyAdapterFactory;
    getScanner?: () => AntivirusScanner;
    getStore?: () => ObjectStore;
    isOutboundEnabled?: () => boolean;
  },
) {
  const textBody = input.textBody.trim();
  if (!textBody) {
    throw new Error("Reply cannot be empty");
  }
  assertHumanInitiatedClientReply({
    actorId: input.actor.id,
    ticketId: input.ticketId,
  });

  // getTicketForUser is the server authorization seam. Nothing external may
  // happen before it succeeds. Followers may load the ticket but cannot send.
  const ticket = await getTicketForUser(prisma, input.ticketId, input.actor);
  if (!actorMayWorkTicket(input.actor, ticket)) {
    throw new Error("Ticket is not assigned to this CS Executive");
  }
  const files = input.attachments ?? [];
  if (files.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new Error(
      `A message can include at most ${MAX_ATTACHMENTS_PER_MESSAGE} attachments`,
    );
  }
  const scanner = (input.getScanner ?? getAntivirusScanner)();
  for (const file of files) {
    validateAttachmentMeta({
      mimeType: file.mimeType,
      sizeBytes: file.body.byteLength,
    });
    const scanStatus = await scanner.scan(file.body);
    if (scanStatus !== "CLEAN") {
      throw new Error("This attachment did not pass the virus scan");
    }
  }

  const lastInbound = [...ticket.messages]
    .reverse()
    .find((message) => message.direction === "INBOUND");
  const subject = ticket.subject.startsWith("Re:")
    ? ticket.subject
    : `Re: ${ticket.subject}`;
  const references =
    lastInbound?.referencesHeader ?? lastInbound?.gmailMessageId;
  const ccAddresses = normalizeConversationCc({
    addresses: input.ccAddresses ?? [],
    mailboxAddress: ticket.mailbox.address,
    customerEmail: ticket.customerEmail,
  });
  const sender = await prisma.user.findUniqueOrThrow({
    where: { id: input.actor.id },
    select: { name: true, designation: true },
  });
  const signed = appendReplySignature(textBody, sender, ticket.mailbox.address);
  const htmlBody = `${messageBodyToHtml(textBody)}${signed.signatureHtml}`;
  const sentAt = new Date();
  const outboundEnabled = (input.isOutboundEnabled ?? isOutboundEmailEnabled)();
  const sent = outboundEnabled
    ? await (input.getAdapter ?? getGmailAdapter)({
        id: ticket.mailbox.id,
        address: ticket.mailbox.address,
      }).sendReply({
        threadId: ticket.gmailThreadId,
        subject,
        to: [ticket.customerEmail],
        cc: ccAddresses,
        textBody: signed.textBody,
        htmlBody,
        inReplyTo: lastInbound?.gmailMessageId,
        references,
        attachments: files.map((file) => ({
          filename: file.fileName,
          mimeType: file.mimeType,
          data: file.body,
        })),
      })
    : { messageId: `held-${randomUUID()}`, threadId: ticket.gmailThreadId };
  const delivery = outboundEnabled ? "SENT" : "HELD";

  let persistenceError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await recordAgentReply(prisma, {
        ticketId: ticket.id,
        actor: input.actor,
        gmailMessageId: sent.messageId,
        fromAddress: ticket.mailbox.address,
        toAddresses: [ticket.customerEmail],
        ccAddresses,
        subject,
        textBody: signed.textBody,
        htmlBody,
        inReplyTo: lastInbound?.gmailMessageId,
        referencesHeader: references,
        sentAt,
        delivery,
        afterStatus: input.afterStatus,
      });
      await persistOutboundAttachments(prisma, {
        ticketId: ticket.id,
        mailboxId: ticket.mailbox.id,
        gmailMessageId: sent.messageId,
        files,
        getStore: input.getStore,
        getScanner: input.getScanner,
      });
      return { ...sent, delivery };
    } catch (error) {
      persistenceError = error;
      const recorded = await prisma.ticketMessage.findUnique({
        where: {
          ticketId_gmailMessageId: {
            ticketId: ticket.id,
            gmailMessageId: sent.messageId,
          },
        },
        select: { id: true },
      });
      if (recorded) {
        await persistOutboundAttachments(prisma, {
          ticketId: ticket.id,
          mailboxId: ticket.mailbox.id,
          gmailMessageId: sent.messageId,
          files,
          getStore: input.getStore,
          getScanner: input.getScanner,
        }).catch(() => undefined);
        return { ...sent, delivery };
      }
    }
  }

  process.stderr.write(
    `ticket_reply_record_failed ticketId=${ticket.id} gmailMessageId=${sent.messageId}\n`,
  );
  throw new Error(
    "The reply was sent, but its local record could not be confirmed. Do not resend; ask an administrator to reconcile it.",
    { cause: persistenceError },
  );
}

async function persistOutboundAttachments(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    mailboxId: string;
    gmailMessageId: string;
    files: TicketReplyAttachment[];
    getStore?: () => ObjectStore;
    getScanner?: () => AntivirusScanner;
  },
) {
  if (input.files.length === 0) {
    return;
  }
  const message = await prisma.ticketMessage.findUnique({
    where: {
      ticketId_gmailMessageId: {
        ticketId: input.ticketId,
        gmailMessageId: input.gmailMessageId,
      },
    },
    select: { id: true },
  });
  if (!message) {
    return;
  }
  const store = (input.getStore ?? getObjectStore)();
  const scanner = (input.getScanner ?? getAntivirusScanner)();
  for (const file of input.files) {
    const existing = await prisma.attachment.findFirst({
      where: {
        messageId: message.id,
        fileName: file.fileName.replace(/[^\w.\- ()]/g, "_"),
        sizeBytes: file.body.byteLength,
      },
      select: { id: true },
    });
    if (existing) {
      continue;
    }
    await ingestAttachment(prisma, store, scanner, {
      ticketId: input.ticketId,
      mailboxId: input.mailboxId,
      messageId: message.id,
      fileName: file.fileName,
      mimeType: file.mimeType,
      body: file.body,
    });
  }
}
