"use server";

import { revalidatePath } from "next/cache";

import { requireRole, requireUser } from "../../../lib/auth/guards";
import { signedDownloadUrl } from "../../../lib/attachments/pipeline";
import { getGmailAdapter } from "../../../lib/gmail/adapter-factory";
import { getPrismaClient } from "../../../lib/prisma";
import { getObjectStore } from "../../../lib/storage/factory";
import {
  assignTicket,
  addInternalNote,
  changeTicketStatus,
  recordAgentReply,
  updateTicketTriage,
} from "../../../lib/tickets/server/ticket-service";
import type { IntakeChannel, TicketCategory } from "../../../lib/tickets/domain/category";
import type { TicketStatus } from "../../../lib/tickets/domain/status";

export type TicketActionState = {
  error?: string;
  downloadUrl?: string;
};

function fail(error: unknown): TicketActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

export async function assignTicketAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await assignTicket(getPrismaClient(), {
      ticketId: String(formData.get("ticketId") ?? ""),
      assigneeId: String(formData.get("assigneeId") ?? ""),
      actor,
    });
    revalidatePath("/workspace/assignment");
    revalidatePath("/workspace/support-desk");
    revalidatePath("/workspace/tickets");
    revalidatePath("/workspace/assigned-task");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function changeStatusAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    await changeTicketStatus(getPrismaClient(), {
      ticketId,
      toStatus: String(formData.get("toStatus") ?? "") as TicketStatus,
      actor,
      reason: String(formData.get("reason") ?? "Updated from workspace"),
    });
    revalidatePath("/workspace/tickets");
    revalidatePath(`/workspace/tickets/${ticketId}`);
    revalidatePath("/workspace/support-desk");
    revalidatePath("/workspace/assigned-task");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function replyToTicketAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const textBody = String(formData.get("textBody") ?? "").trim();
    if (!textBody) {
      return { error: "Reply cannot be empty" };
    }
    const prisma = getPrismaClient();
    const ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      include: { mailbox: true, messages: { orderBy: { sentAt: "asc" } } },
    });
    const lastInbound = [...ticket.messages]
      .reverse()
      .find((message) => message.direction === "INBOUND");
    const gmail = getGmailAdapter(ticket.mailboxId);
    const sent = await gmail.sendReply({
      threadId: ticket.gmailThreadId,
      subject: ticket.subject.startsWith("Re:")
        ? ticket.subject
        : `Re: ${ticket.subject}`,
      to: [ticket.customerEmail],
      textBody,
      inReplyTo: lastInbound?.gmailMessageId,
      references: lastInbound?.referencesHeader ?? lastInbound?.gmailMessageId,
    });
    await recordAgentReply(prisma, {
      ticketId,
      actor,
      gmailMessageId: sent.messageId,
      fromAddress: ticket.mailbox.address,
      toAddresses: [ticket.customerEmail],
      subject: ticket.subject.startsWith("Re:")
        ? ticket.subject
        : `Re: ${ticket.subject}`,
      textBody,
      inReplyTo: lastInbound?.gmailMessageId,
      referencesHeader:
        lastInbound?.referencesHeader ?? lastInbound?.gmailMessageId,
      sentAt: new Date(),
    });
    revalidatePath(`/workspace/tickets/${ticketId}`);
    revalidatePath("/workspace/support-desk");
    revalidatePath("/workspace/assigned-task");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function addInternalNoteAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    await addInternalNote(getPrismaClient(), {
      ticketId,
      actor,
      body: String(formData.get("body") ?? ""),
    });
    revalidatePath(`/workspace/tickets/${ticketId}`);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function updateTicketTriageAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const projectReference = String(formData.get("projectReference") ?? "").trim();
    const clientDueLabel = String(formData.get("clientDueLabel") ?? "").trim();
    await updateTicketTriage(getPrismaClient(), {
      ticketId,
      actor,
      category: String(formData.get("category") ?? "") as TicketCategory,
      intakeChannel: String(
        formData.get("intakeChannel") ?? "",
      ) as IntakeChannel,
      projectReference: projectReference || null,
      clientDueLabel: clientDueLabel || null,
      actionable: String(formData.get("actionable") ?? "true") === "true",
    });
    revalidatePath(`/workspace/tickets/${ticketId}`);
    revalidatePath("/workspace/support-desk");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function requestAttachmentDownloadAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const downloadUrl = await signedDownloadUrl(
      getPrismaClient(),
      getObjectStore(),
      {
        attachmentId: String(formData.get("attachmentId") ?? ""),
        requesterId: actor.id,
        role: actor.role,
      },
    );
    return { downloadUrl };
  } catch {
    return { error: "Attachment is not available for download" };
  }
}
