"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { getAntivirusScanner } from "../../../lib/antivirus/factory";
import type { AppRole } from "../../../lib/auth/authorization";
import { requireRole, requireUser } from "../../../lib/auth/guards";
import { ingestAttachment, signedDownloadUrl } from "../../../lib/attachments/pipeline";
import { normalizeAttachmentMimeType } from "../../../lib/messages/domain";
import { getPrismaClient } from "../../../lib/prisma";
import { getObjectStore } from "../../../lib/storage/factory";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_MESSAGE_ATTACHMENT_BYTES,
} from "../../../lib/storage/types";
import type { IntakeChannel, TicketCategory } from "../../../lib/tickets/domain/category";
import { ASSIGNMENT_ERRORS } from "../../../lib/tickets/domain/assignment";
import { TICKET_PRIORITIES } from "../../../lib/tickets/domain/priority";
import {
  canTransition,
  TICKET_STATUSES,
  type TicketStatus,
} from "../../../lib/tickets/domain/status";
import {
  applyAiTriage,
  assignTicket,
  addInternalNote,
  changeTicketStatus,
  createFollowUpTicket,
  mutateTicketTags,
  releaseTicket,
  removeTicketFollower,
  takeTicket,
  updateTicketPriority,
  updateTicketTriage,
  addTicketFollower,
  setTicketAssignee,
} from "../../../lib/tickets/server/ticket-service";
import {
  createReplyTemplate,
  deleteReplyTemplate,
  updateReplyTemplate,
} from "../../../lib/tickets/server/reply-templates";
import { sendTicketReply } from "../../../lib/tickets/server/send-ticket-reply";
import { reassignTicket } from "../../../lib/tickets/server/assignment-service";

export type TicketActionState = {
  error?: string;
  downloadUrl?: string;
};

function fail(error: unknown): TicketActionState {
  return {
    error: actionErrorMessage(error),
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

export async function reassignTicketAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const ticketId = String(formData.get("ticketId") ?? "");
    await reassignTicket(getPrismaClient(), {
      ticketId,
      assigneeId: String(formData.get("assigneeId") ?? ""),
      actor,
    });
    revalidateTicketPaths(ticketId);
    revalidatePath("/workspace/assignment");
    revalidatePath("/workspace/handover");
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
    revalidateTicketPaths(ticketId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function changeStatusFromBoardAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const fromStatus = String(formData.get("fromStatus") ?? "") as TicketStatus;
    const toStatus = String(formData.get("toStatus") ?? "") as TicketStatus;
    if (!canTransition(fromStatus, toStatus)) {
      return {
        error: `Cannot move from ${statusText(fromStatus)} to ${statusText(toStatus)}.`,
      };
    }
    await changeTicketStatus(getPrismaClient(), {
      ticketId,
      toStatus,
      actor,
      reason: "Updated from support desk board",
    });
    revalidateTicketPaths(ticketId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function setTicketAssigneeAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const ticketId = String(formData.get("ticketId") ?? "");
    const assigneeId = String(formData.get("assigneeId") ?? "").trim();
    await setTicketAssignee(getPrismaClient(), {
      ticketId,
      assigneeId: assigneeId === "" ? null : assigneeId,
      actor,
    });
    revalidateTicketPaths(ticketId);
    revalidatePath("/workspace/assignment");
    revalidatePath("/workspace/handover");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function takeTicketAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    await takeTicket(getPrismaClient(), { ticketId, actor });
    revalidateTicketPaths(ticketId);
    revalidatePath("/workspace/assignment");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function releaseTicketAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const reason = String(formData.get("reason") ?? "");
    await releaseTicket(getPrismaClient(), { ticketId, actor, reason });
    revalidateTicketPaths(ticketId);
    revalidatePath("/workspace/assignment");
    revalidatePath("/workspace/handover");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function updateTicketPriorityAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const priority = String(formData.get("priority") ?? "");
    if (!TICKET_PRIORITIES.includes(priority as (typeof TICKET_PRIORITIES)[number])) {
      throw new Error("Choose a valid priority");
    }
    await updateTicketPriority(getPrismaClient(), {
      ticketId,
      actor,
      priority: priority as (typeof TICKET_PRIORITIES)[number],
      reason: "Priority updated from ticket detail",
    });
    revalidateTicketPaths(ticketId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function mutateTicketTagsAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const add = String(formData.get("add") ?? "");
    const remove = String(formData.get("remove") ?? "");
    await mutateTicketTags(getPrismaClient(), {
      ticketId,
      actor,
      add: add ? [add] : undefined,
      remove: remove ? [remove] : undefined,
      reason: "Tags updated from ticket detail",
    });
    revalidateTicketPaths(ticketId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function addTicketFollowerAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await addTicketFollower(getPrismaClient(), {
      ticketId: String(formData.get("ticketId") ?? ""),
      userId: String(formData.get("userId") ?? ""),
      actor,
    });
    revalidateTicketPaths(String(formData.get("ticketId") ?? ""));
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function removeTicketFollowerAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await removeTicketFollower(getPrismaClient(), {
      ticketId: String(formData.get("ticketId") ?? ""),
      userId: String(formData.get("userId") ?? ""),
      actor,
    });
    revalidateTicketPaths(String(formData.get("ticketId") ?? ""));
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function createFollowUpTicketAction(formData: FormData) {
  const actor = await requireUser();
  const ticketId = String(formData.get("ticketId") ?? "");
  const followUp = await createFollowUpTicket(getPrismaClient(), {
    ticketId,
    actor,
  });
  revalidateTicketPaths(ticketId);
  revalidateTicketPaths(followUp.id);
  redirect(`/workspace/tickets/${followUp.id}`);
}

function revalidateTicketPaths(ticketId: string) {
  revalidatePath("/workspace/tickets");
  revalidatePath(`/workspace/tickets/${ticketId}`);
  revalidatePath("/workspace/support-desk");
  revalidatePath("/workspace/assigned-task");
}

const BULK_LIMIT = 100;

const bulkInputSchema = z.object({
  ticketIds: z.array(z.string().min(1)).min(1).max(BULK_LIMIT),
  operation: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("status"), toStatus: z.enum(TICKET_STATUSES) }),
    z.object({ kind: z.literal("priority"), priority: z.enum(TICKET_PRIORITIES) }),
    z.object({ kind: z.literal("take") }),
    z.object({ kind: z.literal("release") }),
    z.object({ kind: z.literal("assign"), assigneeId: z.string().min(1) }),
    z.object({ kind: z.literal("tag-add"), tag: z.string().min(1) }),
    z.object({ kind: z.literal("tag-remove"), tag: z.string().min(1) }),
  ]),
});

export type BulkTicketOperation = z.infer<typeof bulkInputSchema>["operation"];

export type BulkTicketResult = {
  attempted: number;
  succeeded: number;
  failed: Array<{ ticketId: string; number: string; reason: string }>;
  error?: string;
};

/**
 * Bulk edits apply per ticket rather than as one transaction, so a ticket that
 * cannot legally move does not block the rest. Every rejection is reported back
 * with the ticket number and a plain-language reason.
 */
export async function bulkTicketAction(
  input: unknown,
): Promise<BulkTicketResult> {
  const empty: BulkTicketResult = { attempted: 0, succeeded: 0, failed: [] };
  const parsed = bulkInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ...empty,
      error: `Select between 1 and ${BULK_LIMIT} tickets and a valid action.`,
    };
  }

    const { operation } = parsed.data;
    const ticketIds = [...new Set(parsed.data.ticketIds)];

    try {
      const actor =
        operation.kind === "assign"
          ? await requireRole(["ADMIN"])
          : await requireUser();
      if (
        (operation.kind === "take" || operation.kind === "release") &&
        actor.role !== "ADMIN"
      ) {
        throw new Error(ASSIGNMENT_ERRORS.VIEWS_QUEUE_FORBIDDEN);
      }
    const prisma = getPrismaClient();
    const tickets = await prisma.ticket.findMany({
      where: { id: { in: ticketIds } },
      select: { id: true, number: true, status: true },
    });
    const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]));

    const failed: BulkTicketResult["failed"] = [];
    let succeeded = 0;
    const succeededTicketIds: string[] = [];

    for (const ticketId of ticketIds) {
      const ticket = byId.get(ticketId);
      if (!ticket) {
        failed.push({
          ticketId,
          number: ticketId,
          reason: "Ticket is no longer available.",
        });
        continue;
      }
      try {
        await applyBulkOperation(prisma, {
          ticketId,
          currentStatus: ticket.status,
          actor,
          operation,
        });
        succeeded += 1;
        succeededTicketIds.push(ticketId);
      } catch (error) {
        failed.push({
          ticketId,
          number: ticket.number,
          reason: actionErrorMessage(error, "This ticket could not be updated."),
        });
      }
    }

    revalidatePath("/workspace/support-desk");
    revalidatePath("/workspace/tickets");
    revalidatePath("/workspace/assigned-task");
    revalidatePath("/workspace/assignment");
    for (const ticketId of succeededTicketIds) {
      revalidatePath(`/workspace/tickets/${ticketId}`);
    }
    return { attempted: ticketIds.length, succeeded, failed };
  } catch (error) {
    return { ...empty, attempted: ticketIds.length, error: actionErrorMessage(error) };
  }
}

async function applyBulkOperation(
  prisma: ReturnType<typeof getPrismaClient>,
  input: {
    ticketId: string;
    currentStatus: TicketStatus;
    actor: { id: string; role: AppRole };
    operation: BulkTicketOperation;
  },
): Promise<void> {
  const { actor, operation, ticketId } = input;
  switch (operation.kind) {
    case "status": {
      if (!canTransition(input.currentStatus, operation.toStatus)) {
        throw new Error(
          `Cannot move from ${statusText(input.currentStatus)} to ${statusText(operation.toStatus)}.`,
        );
      }
      await changeTicketStatus(prisma, {
        ticketId,
        toStatus: operation.toStatus,
        actor,
        reason: "Bulk update from Support Desk",
      });
      return;
    }
    case "priority": {
      await updateTicketPriority(prisma, {
        ticketId,
        actor,
        priority: operation.priority,
        reason: "Bulk update from Support Desk",
      });
      return;
    }
    case "take": {
      if (actor.role !== "ADMIN") {
        throw new Error(ASSIGNMENT_ERRORS.VIEWS_QUEUE_FORBIDDEN);
      }
      await takeTicket(prisma, { ticketId, actor });
      return;
    }
    case "release": {
      if (actor.role !== "ADMIN") {
        throw new Error(ASSIGNMENT_ERRORS.VIEWS_QUEUE_FORBIDDEN);
      }
      await releaseTicket(prisma, { ticketId, actor });
      return;
    }
    case "assign": {
      await assignTicket(prisma, {
        ticketId,
        assigneeId: operation.assigneeId,
        actor,
      });
      return;
    }
    case "tag-add": {
      await mutateTicketTags(prisma, {
        ticketId,
        actor,
        add: [operation.tag],
        reason: "Bulk update from ticket views",
      });
      return;
    }
    case "tag-remove": {
      await mutateTicketTags(prisma, {
        ticketId,
        actor,
        remove: [operation.tag],
        reason: "Bulk update from ticket views",
      });
      return;
    }
  }
}

/** Lower-cased so `actionErrorMessage` does not mistake a status for a secret. */
function statusText(status: TicketStatus): string {
  return status.replaceAll("_", " ").toLowerCase();
}

function parseAfterStatus(
  value: FormDataEntryValue | null,
): TicketStatus | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) {
    return undefined;
  }
  if (!(TICKET_STATUSES as readonly string[]).includes(raw)) {
    throw new Error("Submit-as status is not valid");
  }
  return raw as TicketStatus;
}

async function filesFromForm(formData: FormData) {
  const files: Array<{ fileName: string; mimeType: string; body: Buffer }> = [];
  const entries = formData.getAll("files");
  if (entries.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new Error(
      `A message can include at most ${MAX_ATTACHMENTS_PER_MESSAGE} attachments`,
    );
  }
  let totalBytes = 0;
  for (const entry of entries) {
    if (typeof File === "undefined" || !(entry instanceof File) || entry.size === 0) {
      continue;
    }
    if (entry.size > MAX_ATTACHMENT_BYTES) {
      throw new Error("Attachment exceeds the allowed size");
    }
    totalBytes += entry.size;
    if (totalBytes > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new Error("The combined attachments exceed the allowed size");
    }
    files.push({
      fileName: entry.name,
      mimeType: normalizeAttachmentMimeType(entry.name, entry.type),
      body: Buffer.from(await entry.arrayBuffer()),
    });
  }
  return files;
}

export async function createReplyTemplateAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    await requireRole(["ADMIN"]);
    const mailboxId = String(formData.get("mailboxId") ?? "").trim();
    await createReplyTemplate(getPrismaClient(), {
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      mailboxId: mailboxId || null,
      sortOrder: Number(formData.get("sortOrder") ?? 0),
    });
    revalidatePath("/workspace/templates");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function updateReplyTemplateAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    await requireRole(["ADMIN"]);
    const mailboxId = String(formData.get("mailboxId") ?? "").trim();
    await updateReplyTemplate(getPrismaClient(), {
      templateId: String(formData.get("templateId") ?? ""),
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      mailboxId: mailboxId || null,
      sortOrder: Number(formData.get("sortOrder") ?? 0),
    });
    revalidatePath("/workspace/templates");
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function deleteReplyTemplateAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    await requireRole(["ADMIN"]);
    await deleteReplyTemplate(
      getPrismaClient(),
      String(formData.get("templateId") ?? ""),
    );
    revalidatePath("/workspace/templates");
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
    await sendTicketReply(prisma, {
      ticketId,
      actor,
      textBody,
      ccAddresses: formData.getAll("cc").map((value) => String(value)),
      afterStatus: parseAfterStatus(formData.get("afterStatus")),
      attachments: await filesFromForm(formData),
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
    const prisma = getPrismaClient();
    const note = await addInternalNote(prisma, {
      ticketId,
      actor,
      body: String(formData.get("body") ?? ""),
    });
    const files = await filesFromForm(formData);
    for (const file of files) {
      await ingestAttachment(
        prisma,
        getObjectStore(),
        getAntivirusScanner(),
        {
          ticketId,
          mailboxId: note.ticket.mailboxId,
          messageId: note.messageId,
          fileName: file.fileName,
          mimeType: file.mimeType,
          body: file.body,
        },
      );
    }
    const afterStatus = parseAfterStatus(formData.get("afterStatus"));
    if (afterStatus) {
      await changeTicketStatus(prisma, {
        ticketId,
        toStatus: afterStatus,
        actor,
        reason: "Submitted with internal note",
      });
    }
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

export async function applyAiTriageAction(
  _previous: TicketActionState,
  formData: FormData,
): Promise<TicketActionState> {
  try {
    const actor = await requireUser();
    const ticketId = String(formData.get("ticketId") ?? "");
    const insightId = String(formData.get("insightId") ?? "");
    await applyAiTriage(getPrismaClient(), {
      ticketId,
      actor,
      insightId,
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
