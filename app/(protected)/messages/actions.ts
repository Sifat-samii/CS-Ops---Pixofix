"use server";

import { actionErrorMessage } from "../../../lib/actions/errors";
import { requireRole, requireUser } from "../../../lib/auth/guards";
import { getAntivirusScanner } from "../../../lib/antivirus/factory";
import { getPrismaClient } from "../../../lib/prisma";
import { getObjectStore } from "../../../lib/storage/factory";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_MESSAGE_ATTACHMENT_BYTES,
} from "../../../lib/storage/types";
import { normalizeAttachmentMimeType } from "../../../lib/messages/domain";
import { signedMessageDownloadUrl } from "../../../lib/messages/server/attachments";
import {
  archiveChannel,
  createChannel,
  createChannelTemplate,
  deleteChannelTemplate,
  deleteMessage,
  editMessage,
  forwardMessage,
  listConversationMembers,
  markRead,
  openDirectMessage,
  searchMessages,
  sendMessage,
  setConversationStarred,
  toggleReaction,
  updateChannel,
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
  starred?: boolean;
  defaultStarred?: boolean;
  title?: string;
  topic?: string | null;
};

function fail(error: unknown): MessageActionState {
  return {
    error: actionErrorMessage(error),
  };
}

export async function setConversationStarredAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireUser();
  try {
    const conversationId = String(formData.get("conversationId") ?? "");
    const result = await setConversationStarred(getPrismaClient(), {
      actor,
      conversationId,
      starred: String(formData.get("starred") ?? "") === "true",
    });
    return { conversationId, ...result };
  } catch (error) {
    return fail(error);
  }
}

function optionalId(value: FormDataEntryValue | null): string | undefined {
  const id = String(value ?? "").trim();
  return id.length > 0 ? id : undefined;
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
    const conversation = await createChannel(getPrismaClient(), {
      actor,
      name: String(formData.get("name") ?? ""),
      topic: topic.length > 0 ? topic : undefined,
    });
    return { conversationId: conversation.id };
  } catch (error) {
    return fail(error);
  }
}
export async function updateChannelAction(
  _previous: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const topic = String(formData.get("topic") ?? "").trim();
    const conversation = await updateChannel(getPrismaClient(), {
      actor,
      conversationId: String(formData.get("conversationId") ?? ""),
      name: String(formData.get("name") ?? ""),
      topic: topic.length > 0 ? topic : undefined,
    });
    return {
      conversationId: conversation.id,
      title: `#${conversation.name ?? ""}`,
      topic: conversation.topic,
    };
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

