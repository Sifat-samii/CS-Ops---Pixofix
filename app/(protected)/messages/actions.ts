"use server";

import { requireRole, requireUser } from "../../../lib/auth/guards";
import { getAntivirusScanner } from "../../../lib/antivirus/factory";
import { getPrismaClient } from "../../../lib/prisma";
import { getObjectStore } from "../../../lib/storage/factory";
import { MAX_ATTACHMENT_BYTES } from "../../../lib/storage/types";
import { normalizeAttachmentMimeType } from "../../../lib/messages/domain";
import { signedMessageDownloadUrl } from "../../../lib/messages/server/attachments";
import {
  archiveChannel,
  addChannelMembers,
  createChannel,
  createChannelTemplate,
  deleteChannelTemplate,
  deleteMessage,
  editMessage,
  forwardMessage,
  listConversationMembers,
  markRead,
  openDirectMessage,
  removeChannelMember,
  searchMessages,
  sendMessage,
  toggleReaction,
  type SearchHit,
} from "../../../lib/messages/server/message-service";

export type MessageActionState = {
  error?: string;
  conversationId?: string;
  messageId?: string;
  downloadUrl?: string;
  hits?: SearchHit[];
  members?: Array<{ id: string; name: string; employeeId: string }>;
  templates?: Array<{ id: string; title: string; body: string }>;
};

function fail(error: unknown): MessageActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

function optionalId(value: FormDataEntryValue | null): string | undefined {
  const id = String(value ?? "").trim();
  return id.length > 0 ? id : undefined;
}

async function filesFromForm(formData: FormData) {
  const files: Array<{ fileName: string; mimeType: string; body: Buffer }> = [];
  for (const entry of formData.getAll("files")) {
    if (typeof File === "undefined" || !(entry instanceof File) || entry.size === 0) {
      continue;
    }
    if (entry.size > MAX_ATTACHMENT_BYTES) {
      throw new Error("Attachment exceeds the allowed size");
    }
    const mimeType = normalizeAttachmentMimeType(entry.name, entry.type);
    files.push({
      fileName: entry.name,
      mimeType,
      body: Buffer.from(await entry.arrayBuffer()),
    });
  }
  return files;
}

export async function createChannelAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const topic = String(formData.get("topic") ?? "").trim();
    const addAllMembers = formData.get("addAllMembers") !== "false";
    const memberIds = formData
      .getAll("memberIds")
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0);
    const conversation = await createChannel(getPrismaClient(), {
      actor,
      name: String(formData.get("name") ?? ""),
      topic: topic.length > 0 ? topic : undefined,
      addAllMembers,
      memberIds: addAllMembers ? undefined : memberIds,
    });
    return { conversationId: conversation.id };
  } catch (error) {
    return fail(error);
  }
}

export async function listChannelMembersAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const members = await listConversationMembers(getPrismaClient(), {
      actor,
      conversationId: String(formData.get("conversationId") ?? ""),
    });
    return {
      conversationId: String(formData.get("conversationId") ?? ""),
      members,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function addChannelMembersAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    const userIds = formData
      .getAll("userIds")
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0);
    const members = await addChannelMembers(getPrismaClient(), {
      actor,
      conversationId,
      userIds,
    });
    return { conversationId, members };
  } catch (error) {
    return fail(error);
  }
}

export async function removeChannelMemberAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    const members = await removeChannelMember(getPrismaClient(), {
      actor,
      conversationId,
      userId: String(formData.get("userId") ?? ""),
    });
    return { conversationId, members };
  } catch (error) {
    return fail(error);
  }
}

export async function createChannelTemplateAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    const templates = await createChannelTemplate(getPrismaClient(), {
      actor,
      conversationId,
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
    });
    return { conversationId, templates };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteChannelTemplateAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    const templates = await deleteChannelTemplate(getPrismaClient(), {
      actor,
      conversationId,
      templateId: String(formData.get("templateId") ?? ""),
    });
    return { conversationId, templates };
  } catch (error) {
    return fail(error);
  }
}

export async function archiveChannelAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const conversation = await archiveChannel(getPrismaClient(), {
      actor,
      conversationId: String(formData.get("conversationId") ?? ""),
    });
    return { conversationId: conversation.id };
  } catch (error) {
    return fail(error);
  }
}

export async function openDirectMessageAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const conversation = await openDirectMessage(getPrismaClient(), {
      actor,
      otherUserId: String(formData.get("otherUserId") ?? ""),
    });
    return { conversationId: conversation.id };
  } catch (error) {
    return fail(error);
  }
}

export async function sendMessageAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const message = await sendMessage(
      getPrismaClient(),
      getObjectStore(),
      getAntivirusScanner(),
      {
        actor,
        conversationId: String(formData.get("conversationId") ?? ""),
        body: String(formData.get("body") ?? ""),
        parentId: optionalId(formData.get("parentId")),
        quotedMessageId: optionalId(formData.get("quotedMessageId")),
        files: await filesFromForm(formData),
        mentionedUserIds: formData
          .getAll("mentionedUserIds")
          .map((value) => String(value))
          .filter((value) => value.length > 0),
      },
    );
    return { conversationId: message.conversationId, messageId: message.id };
  } catch (error) {
    return fail(error);
  }
}

export async function editMessageAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const message = await editMessage(getPrismaClient(), {
      actor,
      messageId: String(formData.get("messageId") ?? ""),
      body: String(formData.get("body") ?? ""),
    });
    return { conversationId: message.conversationId, messageId: message.id };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteMessageAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const message = await deleteMessage(getPrismaClient(), {
      actor,
      messageId: String(formData.get("messageId") ?? ""),
    });
    return { conversationId: message.conversationId, messageId: message.id };
  } catch (error) {
    return fail(error);
  }
}

export async function toggleReactionAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const message = await toggleReaction(getPrismaClient(), {
      actor,
      messageId: String(formData.get("messageId") ?? ""),
      emoji: String(formData.get("emoji") ?? ""),
    });
    return { conversationId: message.conversationId, messageId: message.id };
  } catch (error) {
    return fail(error);
  }
}

export async function forwardMessageAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const note = String(formData.get("note") ?? "").trim();
    const message = await forwardMessage(getPrismaClient(), {
      actor,
      messageId: String(formData.get("messageId") ?? ""),
      destinationConversationId: optionalId(
        formData.get("destinationConversationId"),
      ),
      destinationUserId: optionalId(formData.get("destinationUserId")),
      note: note.length > 0 ? note : undefined,
    });
    return { conversationId: message.conversationId, messageId: message.id };
  } catch (error) {
    return fail(error);
  }
}

export async function markReadAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    await markRead(getPrismaClient(), { actor, conversationId });
    return { conversationId };
  } catch (error) {
    return fail(error);
  }
}

export async function searchMessagesAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const hits = await searchMessages(getPrismaClient(), {
      actor,
      query: String(formData.get("query") ?? ""),
    });
    return { hits };
  } catch (error) {
    return fail(error);
  }
}

export async function requestMessageDownloadAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const downloadUrl = await signedMessageDownloadUrl(
      getPrismaClient(),
      getObjectStore(),
      {
        actor,
        attachmentId: String(formData.get("attachmentId") ?? ""),
      },
    );
    return { downloadUrl };
  } catch (error) {
    return fail(error);
  }
}
