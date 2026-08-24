import type { PrismaClient } from "../../../generated/prisma/client";
import { getGmailAdapter } from "../../gmail/adapter-factory";
import type { GmailAdapter } from "../../gmail/types";
import { assertHumanInitiatedClientReply } from "../domain/outbound-policy";
import {
  getTicketForUser,
  recordAgentReply,
  type TicketActor,
} from "./ticket-service";

export type TicketReplyAdapterFactory = (mailbox: {
  id: string;
  address: string;
}) => GmailAdapter;

/**
 * The complete human-reply workflow. Authorization is deliberately performed
 * before the external Gmail side effect, and persistence retries never resend.
 */
export async function sendTicketReply(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    textBody: string;
    getAdapter?: TicketReplyAdapterFactory;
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
  // happen before it succeeds.
  const ticket = await getTicketForUser(prisma, input.ticketId, input.actor);
  const lastInbound = [...ticket.messages]
    .reverse()
    .find((message) => message.direction === "INBOUND");
  const subject = ticket.subject.startsWith("Re:")
    ? ticket.subject
    : `Re: ${ticket.subject}`;
  const references =
    lastInbound?.referencesHeader ?? lastInbound?.gmailMessageId;
  const adapter = (input.getAdapter ?? getGmailAdapter)({
    id: ticket.mailbox.id,
    address: ticket.mailbox.address,
  });
  const sentAt = new Date();
  const sent = await adapter.sendReply({
    threadId: ticket.gmailThreadId,
    subject,
    to: [ticket.customerEmail],
    textBody,
    inReplyTo: lastInbound?.gmailMessageId,
    references,
  });

  let persistenceError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await recordAgentReply(prisma, {
        ticketId: ticket.id,
        actor: input.actor,
        gmailMessageId: sent.messageId,
        fromAddress: ticket.mailbox.address,
        toAddresses: [ticket.customerEmail],
        subject,
        textBody,
        inReplyTo: lastInbound?.gmailMessageId,
        referencesHeader: references,
        sentAt,
      });
      return sent;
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
        return sent;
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
