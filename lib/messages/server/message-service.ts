import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import type { AppRole } from "../../auth/authorization";
import { messageMentionDedupeKey } from "../../notifications/domain/dedupe-keys";
import { notifyUser } from "../../notifications/server/notification-service";
import type { AntivirusScanner, ObjectStore } from "../../storage/types";
import {
  MAX_MESSAGE_CHARS,
  MESSAGES_ERRORS,
  isConversationUnread,
  normalizeChannelName,
  normalizeTemplateTitle,
  parseMentions,
  sortPair,
  trimTemplateBody,
} from "../domain";
import {
  scanConversationFiles,
  storeCleanConversationFile,
  type StagedConversationFile,
} from "./attachments";

type Db = PrismaClient | Prisma.TransactionClient;

export type MessagesActor = {
  id: string;
  role: AppRole;
};

export type ConversationRecord = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  name: string | null;
  topic: string | null;
  createdById: string;
  archivedAt: Date | null;
  autoAddMembers: boolean;
  defaultStarred: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type RailItem = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  topic: string | null;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
  starred: boolean;
  defaultStarred: boolean;
  otherUserId: string | null;
  lastActivityAt: Date;
};

export type PersonOption = {
  id: string;
  name: string;
  employeeId: string;
};

export type ChannelTemplate = {
  id: string;
  title: string;
  body: string;
};

export type MessageRecord = {
  id: string;
  conversationId: string;
  authorId: string;
  body: string;
  parentId: string | null;
  quotedMessageId: string | null;
  forwardedFromId: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type SearchHit = {
  conversationId: string;
  messageId: string;
  parentId: string | null;
  snippet: string;
  conversationTitle: string;
};

export type SyncReaction = {
  emoji: string;
  count: number;
  userIds: string[];
};

export type SyncMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  author: { name: string; employeeId: string };
  body: string;
  parentId: string | null;
  quotedMessageId: string | null;
  forwardedFromId: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    scanStatus: string;
  }>;
  reactions: SyncReaction[];
  mentions: Array<{ userId: string; kind: "ALL" | "USER" }>;
  replyCount: number;
};

export type SyncPayload = {
  messages: SyncMessage[];
  quotes: SyncMessage[];
  members: PersonOption[];
  templates: ChannelTemplate[];
  viewer: { lastReadAt: Date | null; mentionedAt: Date | null };
};

function requireAdmin(actor: MessagesActor): void {
  if (actor.role !== "ADMIN") {
    throw new Error(MESSAGES_ERRORS.NOT_ADMIN);
  }
}

function toConversationRecord(row: {
  id: string;
  type: "CHANNEL" | "DIRECT";
  name: string | null;
  topic: string | null;
  createdById: string;
  archivedAt: Date | null;
  autoAddMembers?: boolean;
  defaultStarred?: boolean;
  createdAt: Date;
  updatedAt: Date;
}): ConversationRecord {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    topic: row.topic,
    createdById: row.createdById,
    archivedAt: row.archivedAt,
    autoAddMembers: row.autoAddMembers ?? true,
    defaultStarred: row.defaultStarred ?? false,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toMessageRecord(row: {
  id: string;
  conversationId: string;
  authorId: string;
  body: string;
  parentId: string | null;
  quotedMessageId: string | null;
  forwardedFromId: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): MessageRecord {
  return {
    id: row.id,
    conversationId: row.conversationId,
    authorId: row.authorId,
    body: row.body,
    parentId: row.parentId,
    quotedMessageId: row.quotedMessageId,
    forwardedFromId: row.forwardedFromId,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function assertMember(
  db: Db,
  conversationId: string,
  userId: string,
) {
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { conversation: true },
  });
  if (!member) {
    throw new Error(MESSAGES_ERRORS.NOT_MEMBER);
  }
  return member;
}

export async function createChannel(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    name: string;
    topic?: string;
  },
): Promise<ConversationRecord> {
  requireAdmin(input.actor);
  const name = normalizeChannelName(input.name);

  return prisma.$transaction(async (transaction) => {
    const taken = await transaction.conversation.findFirst({
      where: { type: "CHANNEL", name },
      select: { id: true },
    });
    if (taken) {
      throw new Error(MESSAGES_ERRORS.NAME_TAKEN);
    }

    const conversation = await transaction.conversation.create({
      data: {
        type: "CHANNEL",
        name,
        topic: input.topic ?? null,
        createdById: input.actor.id,
        autoAddMembers: true,
      },
    });

    const activeUsers = await transaction.user.findMany({
      where: { accountStatus: "ACTIVE" },
      select: { id: true },
    });
    const memberUserIds = activeUsers.map((user) => user.id);

    if (memberUserIds.length > 0) {
      await transaction.conversationMember.createMany({
        data: memberUserIds.map((userId) => ({
          conversationId: conversation.id,
          userId,
        })),
      });
    }
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "MESSAGES_CHANNEL_CREATED",
        details: {
          conversationId: conversation.id,
          name,
          memberCount: memberUserIds.length,
        },
      },
    });
    return toConversationRecord(conversation);
  });
}

export async function updateChannel(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    conversationId: string;
    name: string;
    topic?: string;
  },
): Promise<ConversationRecord> {
  requireAdmin(input.actor);
  const name = normalizeChannelName(input.name);
  const topic = input.topic?.trim() || null;

  return prisma.$transaction(async (transaction) => {
    const conversation = await transaction.conversation.findUnique({
      where: { id: input.conversationId },
    });
    if (!conversation || conversation.type !== "CHANNEL") {
      throw new Error(MESSAGES_ERRORS.NOT_FOUND);
    }
    const taken = await transaction.conversation.findFirst({
      where: { type: "CHANNEL", name, id: { not: conversation.id } },
      select: { id: true },
    });
    if (taken) {
      throw new Error(MESSAGES_ERRORS.NAME_TAKEN);
    }
    const updated = await transaction.conversation.update({
      where: { id: conversation.id },
      data: { name, topic },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "MESSAGES_CHANNEL_UPDATED",
        details: { conversationId: conversation.id, name, topic },
      },
    });
    return toConversationRecord(updated);
  });
}
export async function archiveChannel(
  prisma: PrismaClient,
  input: { actor: MessagesActor; conversationId: string },
): Promise<ConversationRecord> {
  requireAdmin(input.actor);

  return prisma.$transaction(async (transaction) => {
    const conversation = await transaction.conversation.findUnique({
      where: { id: input.conversationId },
    });
    if (!conversation || conversation.type !== "CHANNEL") {
      throw new Error(MESSAGES_ERRORS.NOT_FOUND);
    }

    const archived = await transaction.conversation.update({
      where: { id: conversation.id },
      data: { archivedAt: new Date() },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "MESSAGES_CHANNEL_ARCHIVED",
        details: { conversationId: conversation.id },
      },
    });
    return toConversationRecord(archived);
  });
}

export async function setConversationStarred(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    conversationId: string;
    starred: boolean;
  },
): Promise<{ starred: boolean; defaultStarred: boolean }> {
  return prisma.$transaction(async (transaction) => {
    const membership = await assertMember(
      transaction,
      input.conversationId,
      input.actor.id,
    );

    if (membership.conversation.type === "CHANNEL" && input.actor.role === "ADMIN") {
      await transaction.conversation.update({
        where: { id: input.conversationId },
        data: { defaultStarred: input.starred },
      });
      await transaction.conversationMember.update({
        where: {
          conversationId_userId: {
            conversationId: input.conversationId,
            userId: input.actor.id,
          },
        },
        data: { starredOverride: null },
      });
      await transaction.auditLog.create({
        data: {
          actorId: input.actor.id,
          targetId: input.actor.id,
          action: "MESSAGES_CHANNEL_STAR_DEFAULT_CHANGED",
          details: {
            conversationId: input.conversationId,
            defaultStarred: input.starred,
          },
        },
      });
      return { starred: input.starred, defaultStarred: input.starred };
    }

    await transaction.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId: input.conversationId,
          userId: input.actor.id,
        },
      },
      data: { starredOverride: input.starred },
    });
    return {
      starred: input.starred,
      defaultStarred: membership.conversation.defaultStarred,
    };
  });
}

export async function openDirectMessage(
  prisma: PrismaClient,
  input: { actor: MessagesActor; otherUserId: string },
): Promise<ConversationRecord> {
  const pair = sortPair(input.actor.id, input.otherUserId);
  const other = await prisma.user.findUnique({
    where: { id: input.otherUserId },
    select: { id: true, accountStatus: true },
  });
  if (!other || other.accountStatus !== "ACTIVE") {
    throw new Error(MESSAGES_ERRORS.PERSON_NOT_FOUND);
  }

  const existing = await prisma.directPair.findFirst({
    where: { userIdLow: pair.userIdLow, userIdHigh: pair.userIdHigh },
    include: { conversation: true },
  });
  if (existing) {
    return toConversationRecord(existing.conversation);
  }

  return prisma.$transaction(async (transaction) => {
    const raced = await transaction.directPair.findFirst({
      where: { userIdLow: pair.userIdLow, userIdHigh: pair.userIdHigh },
      include: { conversation: true },
    });
    if (raced) {
      return toConversationRecord(raced.conversation);
    }

    const conversation = await transaction.conversation.create({
      data: {
        type: "DIRECT",
        createdById: input.actor.id,
        members: {
          create: [{ userId: pair.userIdLow }, { userId: pair.userIdHigh }],
        },
        directPair: {
          create: {
            userIdLow: pair.userIdLow,
            userIdHigh: pair.userIdHigh,
          },
        },
      },
    });
    return toConversationRecord(conversation);
  });
}

export async function addActiveUserToOpenChannels(
  db: Db,
  userId: string,
): Promise<void> {
  const openChannels = await db.conversation.findMany({
    where: { type: "CHANNEL", archivedAt: null, autoAddMembers: true },
    select: { id: true },
  });
  if (openChannels.length === 0) {
    return;
  }
  await db.conversationMember.createMany({
    data: openChannels.map((channel) => ({
      conversationId: channel.id,
      userId,
    })),
    skipDuplicates: true,
  });
}

export async function listPeople(
  db: Db,
  input: { actor: MessagesActor },
): Promise<PersonOption[]> {
  return db.user.findMany({
    where: { accountStatus: "ACTIVE", id: { not: input.actor.id } },
    select: { id: true, name: true, employeeId: true },
    orderBy: { name: "asc" },
  });
}

export async function listConversationMembers(
  db: Db,
  input: { actor: MessagesActor; conversationId: string },
): Promise<PersonOption[]> {
  await assertMember(db, input.conversationId, input.actor.id);
  return loadMemberPeople(db, input.conversationId);
}

async function loadChannelTemplates(
  db: Db,
  conversationId: string,
): Promise<ChannelTemplate[]> {
  const rows = await db.conversationTemplate.findMany({
    where: { conversationId },
    orderBy: [{ title: "asc" }],
    select: { id: true, title: true, body: true },
  });
  return rows;
}

async function assertChannelForTemplates(
  db: Db,
  conversationId: string,
  actorId: string,
) {
  const membership = await assertMember(db, conversationId, actorId);
  if (membership.conversation.type !== "CHANNEL") {
    throw new Error(MESSAGES_ERRORS.NOT_FOUND);
  }
  assertChannelNotArchived(membership.conversation);
  return membership;
}

export async function listChannelTemplates(
  db: Db,
  input: { actor: MessagesActor; conversationId: string },
): Promise<ChannelTemplate[]> {
  await assertChannelForTemplates(db, input.conversationId, input.actor.id);
  return loadChannelTemplates(db, input.conversationId);
}

export async function createChannelTemplate(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    conversationId: string;
    title: string;
    body: string;
  },
): Promise<ChannelTemplate[]> {
  requireAdmin(input.actor);
  const title = normalizeTemplateTitle(input.title);
  const body = trimTemplateBody(input.body);
  if (body.length > MAX_MESSAGE_CHARS) {
    throw new Error(MESSAGES_ERRORS.BODY_TOO_LONG);
  }

  return prisma.$transaction(async (transaction) => {
    await assertChannelForTemplates(
      transaction,
      input.conversationId,
      input.actor.id,
    );
    const taken = await transaction.conversationTemplate.findUnique({
      where: {
        conversationId_title: {
          conversationId: input.conversationId,
          title,
        },
      },
      select: { id: true },
    });
    if (taken) {
      throw new Error(MESSAGES_ERRORS.TEMPLATE_TITLE_TAKEN);
    }
    await transaction.conversationTemplate.create({
      data: {
        conversationId: input.conversationId,
        title,
        body,
        createdById: input.actor.id,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "MESSAGES_CHANNEL_TEMPLATE_CREATED",
        details: { conversationId: input.conversationId, title },
      },
    });
    return loadChannelTemplates(transaction, input.conversationId);
  });
}

export async function deleteChannelTemplate(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    conversationId: string;
    templateId: string;
  },
): Promise<ChannelTemplate[]> {
  requireAdmin(input.actor);

  return prisma.$transaction(async (transaction) => {
    await assertChannelForTemplates(
      transaction,
      input.conversationId,
      input.actor.id,
    );
    const removed = await transaction.conversationTemplate.deleteMany({
      where: {
        id: input.templateId,
        conversationId: input.conversationId,
      },
    });
    if (removed.count === 0) {
      throw new Error(MESSAGES_ERRORS.TEMPLATE_NOT_FOUND);
    }
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "MESSAGES_CHANNEL_TEMPLATE_DELETED",
        details: {
          conversationId: input.conversationId,
          templateId: input.templateId,
        },
      },
    });
    return loadChannelTemplates(transaction, input.conversationId);
  });
}

export async function listRail(
  db: Db,
  input: { actor: MessagesActor },
): Promise<RailItem[]> {
  const memberships = await db.conversationMember.findMany({
    where: { userId: input.actor.id },
    include: {
      conversation: {
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
  if (memberships.length === 0) {
    return [];
  }

  const conversationIds = memberships.map((row) => row.conversationId);
  const [latestAny, latestOther] = await Promise.all([
    db.conversationMessage.groupBy({
      by: ["conversationId"],
      where: { conversationId: { in: conversationIds } },
      _max: { createdAt: true },
    }),
    db.conversationMessage.groupBy({
      by: ["conversationId"],
      where: {
        conversationId: { in: conversationIds },
        authorId: { not: input.actor.id },
        deletedAt: null,
      },
      _max: { createdAt: true },
    }),
  ]);
  const lastActivityById = new Map(
    latestAny.map((row) => [row.conversationId, row._max.createdAt]),
  );
  const otherCreatedById = new Map(
    latestOther.map((row) => [row.conversationId, row._max.createdAt]),
  );

  const items = memberships.map((membership) => {
    const conversation = membership.conversation;
    const other = conversation.members.find(
      (member) => member.userId !== input.actor.id,
    );
    const lastActivityAt =
      lastActivityById.get(conversation.id) ?? conversation.createdAt;
    return {
      id: conversation.id,
      type: conversation.type,
      title:
        conversation.type === "CHANNEL"
          ? `#${conversation.name ?? ""}`
          : (other?.user.name ?? "Direct message"),
      archived: conversation.archivedAt != null,
      topic: conversation.type === "CHANNEL" ? conversation.topic : null,
      unread: isConversationUnread({
        lastReadAt: membership.lastReadAt,
        otherCreatedAt: otherCreatedById.get(conversation.id) ?? null,
      }),
      mentioned: membership.mentionedAt != null,
      starred:
        membership.starredOverride ?? conversation.defaultStarred,
      defaultStarred:
        conversation.type === "CHANNEL" && conversation.defaultStarred,
      otherUserId:
        conversation.type === "DIRECT" ? (other?.user.id ?? null) : null,
      lastActivityAt,
    } satisfies RailItem;
  });

  return items.sort((left, right) => {
    const group = railGroup(left) - railGroup(right);
    if (group !== 0) {
      return group;
    }
    return right.lastActivityAt.getTime() - left.lastActivityAt.getTime();
  });
}

function railGroup(item: RailItem): number {
  if (item.type === "CHANNEL" && !item.archived) {
    return 0;
  }
  if (item.type === "CHANNEL") {
    return 1;
  }
  return 2;
}

function trimMessageBody(body: string, allowEmpty = false): string {
  const trimmed = body.trim();
  if (trimmed.length === 0 && !allowEmpty) {
    throw new Error(MESSAGES_ERRORS.BODY_REQUIRED);
  }
  if (trimmed.length > MAX_MESSAGE_CHARS) {
    throw new Error(MESSAGES_ERRORS.BODY_TOO_LONG);
  }
  return trimmed;
}

function assertChannelNotArchived(conversation: {
  type: "CHANNEL" | "DIRECT";
  archivedAt: Date | null;
}): void {
  if (conversation.type === "CHANNEL" && conversation.archivedAt != null) {
    throw new Error(MESSAGES_ERRORS.ARCHIVED);
  }
}

async function loadMemberPeople(db: Db, conversationId: string) {
  const members = await db.conversationMember.findMany({
    where: { conversationId },
    include: {
      user: { select: { id: true, name: true, employeeId: true } },
    },
  });
  return members.map((member) => ({
    id: member.user.id,
    name: member.user.name,
    employeeId: member.user.employeeId,
  }));
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(id);
  }
  return result;
}

function resolveMentions(input: {
  body: string;
  members: Array<{ id: string; name: string; employeeId: string }>;
  allowAll: boolean;
  authorId: string;
  mentionedUserIds?: string[];
}): { allUserIds: string[]; userMentionIds: string[] } {
  const parsed = parseMentions({
    body: input.body,
    members: input.members,
    allowAll: input.allowAll,
  });
  const memberIds = new Set(input.members.map((member) => member.id));
  const extra = (input.mentionedUserIds ?? []).filter(
    (userId) => memberIds.has(userId) && userId !== input.authorId,
  );
  const userMentionIds = uniqueIds(
    [...parsed.userIds, ...extra].filter((userId) => userId !== input.authorId),
  );
  const allUserIds = parsed.mentionAll
    ? input.members
        .map((member) => member.id)
        .filter((userId) => userId !== input.authorId)
    : [];
  return { allUserIds, userMentionIds };
}

async function persistMentions(
  db: Db,
  input: {
    conversationId: string;
    messageId: string;
    allUserIds: string[];
    userMentionIds: string[];
    now: Date;
  },
): Promise<void> {
  const rows = [
    ...input.allUserIds.map((userId) => ({
      messageId: input.messageId,
      userId,
      kind: "ALL" as const,
    })),
    ...input.userMentionIds.map((userId) => ({
      messageId: input.messageId,
      userId,
      kind: "USER" as const,
    })),
  ];
  if (rows.length > 0) {
    await db.conversationMention.createMany({ data: rows });
  }
  const badgeIds = uniqueIds([...input.allUserIds, ...input.userMentionIds]);
  if (badgeIds.length > 0) {
    await db.conversationMember.updateMany({
      where: {
        conversationId: input.conversationId,
        userId: { in: badgeIds },
      },
      data: { mentionedAt: input.now },
    });
  }
}


async function notifyMentionRecipients(
  db: Db,
  input: {
    messageId: string;
    body: string;
    conversationName: string | null;
    conversationType: "CHANNEL" | "DIRECT";
    authorName: string;
    allUserIds: string[];
    userMentionIds: string[];
  },
): Promise<void> {
  const recipientIds = uniqueIds([
    ...input.allUserIds,
    ...input.userMentionIds,
  ]);
  if (recipientIds.length === 0) {
    return;
  }

  const location =
    input.conversationType === "CHANNEL"
      ? `#${input.conversationName ?? "channel"}`
      : "a direct message";
  const excerpt = input.body.replace(/\s+/g, " ").trim().slice(0, 180);
  await Promise.all(
    recipientIds.map((userId) =>
      notifyUser(db, {
        userId,
        title: `You were mentioned in ${location}`,
        type: "MENTION",
        body: `${input.authorName} mentioned you${excerpt ? `: ${excerpt}` : "."}`,
        dedupeKey: messageMentionDedupeKey(input.messageId, userId),
      }),
    ),
  );
}
export async function sendMessage(
  prisma: PrismaClient,
  store: ObjectStore,
  scanner: AntivirusScanner,
  input: {
    actor: MessagesActor;
    conversationId: string;
    body: string;
    parentId?: string;
    quotedMessageId?: string;
    files?: Array<{ fileName: string; mimeType: string; body: Buffer }>;
    mentionedUserIds?: string[];
  },
): Promise<MessageRecord> {
  const membershipPreview = await assertMember(
    prisma,
    input.conversationId,
    input.actor.id,
  );
  assertChannelNotArchived(membershipPreview.conversation);

  const files = input.files ?? [];
  const scanResults = await scanConversationFiles(scanner, files);
  if (scanResults.some((status) => status !== "CLEAN")) {
    throw new Error(MESSAGES_ERRORS.ATTACHMENT);
  }

  const body = trimMessageBody(input.body, files.length > 0);
  if (input.parentId) {
    if (membershipPreview.conversation.type !== "CHANNEL") {
      throw new Error(MESSAGES_ERRORS.THREAD_NOT_ALLOWED);
    }
    const parent = await prisma.conversationMessage.findUnique({
      where: { id: input.parentId },
    });
    if (
      !parent ||
      parent.conversationId !== input.conversationId ||
      parent.parentId != null
    ) {
      throw new Error(MESSAGES_ERRORS.THREAD_PARENT);
    }
  }
  if (input.quotedMessageId) {
    const quoted = await prisma.conversationMessage.findUnique({
      where: { id: input.quotedMessageId },
    });
    if (!quoted || quoted.conversationId !== input.conversationId) {
      throw new Error(MESSAGES_ERRORS.QUOTE_MISMATCH);
    }
  }

  const staged: StagedConversationFile[] = [];
  for (const file of files) {
    staged.push(
      await storeCleanConversationFile(store, {
        conversationId: input.conversationId,
        fileName: file.fileName,
        mimeType: file.mimeType,
        body: file.body,
      }),
    );
  }

  return prisma.$transaction(async (transaction) => {
    const membership = await assertMember(
      transaction,
      input.conversationId,
      input.actor.id,
    );
    const conversation = membership.conversation;
    assertChannelNotArchived(conversation);

    const members = await loadMemberPeople(transaction, input.conversationId);
    const allowAll = conversation.type === "CHANNEL" && !input.parentId;
    const mentions = resolveMentions({
      body,
      members,
      allowAll,
      authorId: input.actor.id,
      mentionedUserIds: input.mentionedUserIds,
    });

    const message = await transaction.conversationMessage.create({
      data: {
        conversationId: input.conversationId,
        authorId: input.actor.id,
        body,
        parentId: input.parentId ?? null,
        quotedMessageId: input.quotedMessageId ?? null,
      },
    });
    if (staged.length > 0) {
      await transaction.conversationAttachment.createMany({
        data: staged.map((file) => ({
          messageId: message.id,
          fileName: file.fileName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          scanStatus: file.scanStatus,
          objectKey: file.objectKey,
        })),
      });
    }
    const now = new Date();
    await persistMentions(transaction, {
      conversationId: input.conversationId,
      messageId: message.id,
      allUserIds: mentions.allUserIds,
      userMentionIds: mentions.userMentionIds,
      now,
    });
    await notifyMentionRecipients(transaction, {
      messageId: message.id,
      body,
      conversationName: conversation.name,
      conversationType: conversation.type,
      authorName:
        members.find((member) => member.id === input.actor.id)?.name ?? "A teammate",
      allUserIds: mentions.allUserIds,
      userMentionIds: mentions.userMentionIds,
    });
    await transaction.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId: input.conversationId,
          userId: input.actor.id,
        },
      },
      data: {
        lastReadAt: now,
        lastReadMessageId: message.id,
      },
    });
    return toMessageRecord(message);
  });
}

export async function editMessage(
  prisma: PrismaClient,
  input: { actor: MessagesActor; messageId: string; body: string },
): Promise<MessageRecord> {
  return prisma.$transaction(async (transaction) => {
    const message = await transaction.conversationMessage.findUnique({
      where: { id: input.messageId },
      include: { conversation: true },
    });
    if (!message) {
      throw new Error(MESSAGES_ERRORS.MESSAGE_NOT_FOUND);
    }
    await assertMember(transaction, message.conversationId, input.actor.id);
    assertChannelNotArchived(message.conversation);
    if (message.deletedAt != null || message.authorId !== input.actor.id) {
      throw new Error(MESSAGES_ERRORS.CANNOT_EDIT);
    }
    const body = trimMessageBody(input.body);
    const members = await loadMemberPeople(transaction, message.conversationId);
    const allowAll =
      message.conversation.type === "CHANNEL" && message.parentId == null;
    const mentions = resolveMentions({
      body,
      members,
      allowAll,
      authorId: input.actor.id,
    });
    const now = new Date();

    await transaction.conversationMention.deleteMany({
      where: { messageId: message.id },
    });
    const edited = await transaction.conversationMessage.update({
      where: { id: message.id },
      data: { body, editedAt: now },
    });
    await persistMentions(transaction, {
      conversationId: message.conversationId,
      messageId: message.id,
      allUserIds: mentions.allUserIds,
      userMentionIds: mentions.userMentionIds,
      now,
    });
    await notifyMentionRecipients(transaction, {
      messageId: message.id,
      body,
      conversationName: message.conversation.name,
      conversationType: message.conversation.type,
      authorName:
        members.find((member) => member.id === input.actor.id)?.name ?? "A teammate",
      allUserIds: mentions.allUserIds,
      userMentionIds: mentions.userMentionIds,
    });
    return toMessageRecord(edited);
  });
}

export async function deleteMessage(
  prisma: PrismaClient,
  input: { actor: MessagesActor; messageId: string },
): Promise<MessageRecord> {
  return prisma.$transaction(async (transaction) => {
    const message = await transaction.conversationMessage.findUnique({
      where: { id: input.messageId },
      include: { conversation: true },
    });
    if (!message) {
      throw new Error(MESSAGES_ERRORS.MESSAGE_NOT_FOUND);
    }
    await assertMember(transaction, message.conversationId, input.actor.id);
    assertChannelNotArchived(message.conversation);
    if (message.deletedAt != null) {
      throw new Error(MESSAGES_ERRORS.CANNOT_DELETE);
    }
    const isAuthor = message.authorId === input.actor.id;
    if (!isAuthor && input.actor.role !== "ADMIN") {
      throw new Error(MESSAGES_ERRORS.CANNOT_DELETE);
    }

    const tombstone = await transaction.conversationMessage.update({
      where: { id: message.id },
      data: { deletedAt: new Date(), body: "" },
    });
    if (!isAuthor) {
      await transaction.auditLog.create({
        data: {
          actorId: input.actor.id,
          targetId: message.authorId,
          action: "MESSAGES_MESSAGE_DELETED",
          details: {
            conversationId: message.conversationId,
            messageId: message.id,
          },
        },
      });
    }
    return toMessageRecord(tombstone);
  });
}

export async function markRead(
  prisma: PrismaClient,
  input: { actor: MessagesActor; conversationId: string },
): Promise<void> {
  await assertMember(prisma, input.conversationId, input.actor.id);
  const latest = await prisma.conversationMessage.findFirst({
    where: { conversationId: input.conversationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  await prisma.conversationMember.update({
    where: {
      conversationId_userId: {
        conversationId: input.conversationId,
        userId: input.actor.id,
      },
    },
    data: {
      lastReadAt: new Date(),
      lastReadMessageId: latest?.id ?? null,
      mentionedAt: null,
    },
  });
}

export async function toggleReaction(
  prisma: PrismaClient,
  input: { actor: MessagesActor; messageId: string; emoji: string },
): Promise<MessageRecord> {
  return prisma.$transaction(async (transaction) => {
    const message = await transaction.conversationMessage.findUnique({
      where: { id: input.messageId },
      include: { conversation: true },
    });
    if (!message) {
      throw new Error(MESSAGES_ERRORS.MESSAGE_NOT_FOUND);
    }
    await assertMember(transaction, message.conversationId, input.actor.id);
    assertChannelNotArchived(message.conversation);
    if (message.deletedAt != null) {
      throw new Error(MESSAGES_ERRORS.CANNOT_EDIT);
    }

    const existing = await transaction.conversationReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId: message.id,
          userId: input.actor.id,
          emoji: input.emoji,
        },
      },
    });
    if (existing) {
      await transaction.conversationReaction.delete({
        where: { id: existing.id },
      });
    } else {
      await transaction.conversationReaction.create({
        data: {
          messageId: message.id,
          userId: input.actor.id,
          emoji: input.emoji,
        },
      });
    }

    const updated = await transaction.conversationMessage.update({
      where: { id: message.id },
      data: { updatedAt: new Date() },
    });
    return toMessageRecord(updated);
  });
}

export async function forwardMessage(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    messageId: string;
    destinationConversationId?: string;
    destinationUserId?: string;
    note?: string;
  },
): Promise<MessageRecord> {
  const hasConversation = Boolean(input.destinationConversationId);
  const hasUser = Boolean(input.destinationUserId);
  if (hasConversation === hasUser) {
    throw new Error(MESSAGES_ERRORS.FORWARD_TARGET);
  }

  const source = await prisma.conversationMessage.findUnique({
    where: { id: input.messageId },
    include: { attachments: true },
  });
  if (!source) {
    throw new Error(MESSAGES_ERRORS.MESSAGE_NOT_FOUND);
  }
  await assertMember(prisma, source.conversationId, input.actor.id);

  const destination = input.destinationConversationId
    ? (await assertMember(
        prisma,
        input.destinationConversationId,
        input.actor.id,
      )).conversation
    : await openDirectMessage(prisma, {
        actor: input.actor,
        otherUserId: input.destinationUserId!,
      });
  assertChannelNotArchived(destination);

  const note = (input.note ?? "").trim();
  const cleanAttachments = source.attachments.filter(
    (attachment) => attachment.scanStatus === "CLEAN",
  );
  if (
    note.length === 0 &&
    cleanAttachments.length === 0 &&
    source.body.trim().length === 0
  ) {
    throw new Error(MESSAGES_ERRORS.BODY_REQUIRED);
  }
  if (note.length > MAX_MESSAGE_CHARS) {
    throw new Error(MESSAGES_ERRORS.BODY_TOO_LONG);
  }

  return prisma.$transaction(async (transaction) => {
    const membership = await assertMember(
      transaction,
      destination.id,
      input.actor.id,
    );
    assertChannelNotArchived(membership.conversation);
    const members = await loadMemberPeople(transaction, destination.id);
    const allowAll = membership.conversation.type === "CHANNEL";
    const mentions = resolveMentions({
      body: note,
      members,
      allowAll,
      authorId: input.actor.id,
    });
    const message = await transaction.conversationMessage.create({
      data: {
        conversationId: destination.id,
        authorId: input.actor.id,
        body: note,
        forwardedFromId: source.id,
      },
    });
    if (cleanAttachments.length > 0) {
      await transaction.conversationAttachment.createMany({
        data: cleanAttachments.map((attachment) => ({
          messageId: message.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          scanStatus: "CLEAN" as const,
          objectKey: attachment.objectKey,
        })),
      });
    }
    const now = new Date();
    await persistMentions(transaction, {
      conversationId: destination.id,
      messageId: message.id,
      allUserIds: mentions.allUserIds,
      userMentionIds: mentions.userMentionIds,
      now,
    });
    await transaction.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId: destination.id,
          userId: input.actor.id,
        },
      },
      data: {
        lastReadAt: now,
        lastReadMessageId: message.id,
      },
    });
    return toMessageRecord(message);
  });
}

export async function searchMessages(
  prisma: PrismaClient,
  input: { actor: MessagesActor; query: string },
): Promise<SearchHit[]> {
  const query = input.query.trim();
  if (query.length < 1) {
    return [];
  }

  const rows = await prisma.conversationMessage.findMany({
    where: {
      deletedAt: null,
      body: { contains: query, mode: "insensitive" },
      conversation: {
        members: { some: { userId: input.actor.id } },
      },
    },
    include: {
      conversation: {
        include: {
          members: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return rows.map((row) => {
    const other = row.conversation.members.find(
      (member) => member.userId !== input.actor.id,
    );
    return {
      conversationId: row.conversationId,
      messageId: row.id,
      parentId: row.parentId,
      snippet: row.body,
      conversationTitle:
        row.conversation.type === "CHANNEL"
          ? `#${row.conversation.name ?? ""}`
          : (other?.user.name ?? "Direct message"),
    };
  });
}

export async function syncConversation(
  prisma: PrismaClient,
  input: {
    actor: MessagesActor;
    conversationId: string;
    afterUpdatedAt: Date;
    afterId: string;
  },
): Promise<SyncPayload> {
  const membership = await assertMember(
    prisma,
    input.conversationId,
    input.actor.id,
  );
  const rows = await prisma.conversationMessage.findMany({
    where: {
      conversationId: input.conversationId,
      OR: [
        { createdAt: { gt: input.afterUpdatedAt } },
        { updatedAt: { gt: input.afterUpdatedAt } },
        {
          AND: [
            { updatedAt: input.afterUpdatedAt },
            { id: { gt: input.afterId } },
          ],
        },
      ],
    },
    include: syncMessageInclude,
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
  });

  const windowIds = new Set(rows.map((row) => row.id));
  const missingQuoteIds = uniqueIds(
    rows
      .map((row) => row.quotedMessageId)
      .filter((id): id is string => id != null && !windowIds.has(id)),
  );
  const quoteRows =
    missingQuoteIds.length === 0
      ? []
      : await prisma.conversationMessage.findMany({
          where: {
            conversationId: input.conversationId,
            id: { in: missingQuoteIds },
          },
          include: syncMessageInclude,
        });

  return {
    messages: rows.map(toSyncMessage),
    quotes: quoteRows.map(toSyncMessage),
    members: await loadMemberPeople(prisma, input.conversationId),
    templates:
      membership.conversation.type === "CHANNEL"
        ? await loadChannelTemplates(prisma, input.conversationId)
        : [],
    viewer: {
      lastReadAt: membership.lastReadAt,
      mentionedAt: membership.mentionedAt,
    },
  };
}

export async function unreadCount(
  prisma: PrismaClient,
  input: { actor: MessagesActor },
): Promise<number> {
  const memberships = await prisma.conversationMember.findMany({
    where: { userId: input.actor.id },
    select: { conversationId: true, lastReadAt: true },
  });
  if (memberships.length === 0) {
    return 0;
  }
  const latestOther = await prisma.conversationMessage.groupBy({
    by: ["conversationId"],
    where: {
      conversationId: {
        in: memberships.map((membership) => membership.conversationId),
      },
      authorId: { not: input.actor.id },
      deletedAt: null,
    },
    _max: { createdAt: true },
  });
  const latestByConversation = new Map(
    latestOther.map((row) => [row.conversationId, row._max.createdAt]),
  );
  return memberships.filter((membership) =>
    isConversationUnread({
      lastReadAt: membership.lastReadAt,
      otherCreatedAt:
        latestByConversation.get(membership.conversationId) ?? null,
    }),
  ).length;
}

const syncMessageInclude = {
  author: { select: { name: true, employeeId: true } },
  attachments: true,
  reactions: true,
  mentions: true,
  _count: { select: { replies: true } },
} as const;

type SyncMessageRow = Prisma.ConversationMessageGetPayload<{
  include: typeof syncMessageInclude;
}>;

function toSyncMessage(row: SyncMessageRow): SyncMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    authorId: row.authorId,
    author: {
      name: row.author.name,
      employeeId: row.author.employeeId,
    },
    body: row.body,
    parentId: row.parentId,
    quotedMessageId: row.quotedMessageId,
    forwardedFromId: row.forwardedFromId,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    attachments: row.attachments.map((attachment) => ({
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      scanStatus: attachment.scanStatus,
    })),
    reactions: groupReactions(row.reactions),
    mentions: row.mentions.map((mention) => ({
      userId: mention.userId,
      kind: mention.kind,
    })),
    replyCount: row.parentId == null ? row._count.replies : 0,
  };
}

function groupReactions(
  rows: Array<{ emoji: string; userId: string }>,
): SyncReaction[] {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const userIds = grouped.get(row.emoji) ?? [];
    userIds.push(row.userId);
    grouped.set(row.emoji, userIds);
  }
  return [...grouped.entries()].map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    userIds,
  }));
}

