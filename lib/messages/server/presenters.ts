import type { RailItem, SyncMessage, SyncPayload } from "./message-service";

export type MessageView = {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  authorEmployeeId: string;
  body: string;
  parentId: string | null;
  quoted: {
    id: string;
    authorName: string;
    body: string;
    deleted: boolean;
  } | null;
  forwardedFromId: string | null;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
  replyCount: number;
  reactions: Array<{ emoji: string; count: number; mine: boolean }>;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
};

export type RailView = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
};

export type SyncView = {
  messages: MessageView[];
  lastReadAt: string | null;
  mentioned: boolean;
};

export function toRailView(item: RailItem): RailView {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    archived: item.archived,
    unread: item.unread,
    mentioned: item.mentioned,
  };
}

export function toMessageView(
  message: SyncMessage,
  viewerId: string,
  quoted: SyncMessage | null,
): MessageView {
  const deleted = message.deletedAt != null;
  return {
    id: message.id,
    conversationId: message.conversationId,
    authorId: message.authorId,
    authorName: message.author.name,
    authorEmployeeId: message.author.employeeId,
    body: deleted ? "" : message.body,
    parentId: message.parentId,
    quoted: quoted
      ? {
          id: quoted.id,
          authorName: quoted.author.name,
          body: quoted.deletedAt != null ? "" : quoted.body,
          deleted: quoted.deletedAt != null,
        }
      : null,
    forwardedFromId: message.forwardedFromId,
    edited: message.editedAt != null,
    deleted,
    createdAt: message.createdAt.toISOString(),
    replyCount: message.replyCount,
    reactions: message.reactions.map((reaction) => ({
      emoji: reaction.emoji,
      count: reaction.count,
      mine: reaction.userIds.includes(viewerId),
    })),
    attachments: deleted
      ? []
      : message.attachments.map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
        })),
  };
}

export function toSyncView(payload: SyncPayload, viewerId: string): SyncView {
  const byId = new Map(
    [...payload.messages, ...payload.quotes].map((message) => [
      message.id,
      message,
    ]),
  );
  return {
    messages: payload.messages.map((message) =>
      toMessageView(
        message,
        viewerId,
        message.quotedMessageId
          ? (byId.get(message.quotedMessageId) ?? null)
          : null,
      ),
    ),
    lastReadAt: payload.viewer.lastReadAt?.toISOString() ?? null,
    mentioned: payload.viewer.mentionedAt != null,
  };
}
