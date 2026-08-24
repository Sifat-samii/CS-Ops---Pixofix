import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import { MAX_MESSAGE_CHARS, MESSAGES_ERRORS } from "../../lib/messages/domain";
import {
  signedMessageDownloadUrl,
  loadMessageAttachment,
} from "../../lib/messages/server/attachments";
import {
  archiveChannel,
  createChannel,
  createChannelTemplate,
  deleteChannelTemplate,
  deleteMessage,
  editMessage,
  forwardMessage,
  listConversationMembers,
  listPeople,
  listRail,
  markRead,
  openDirectMessage,
  searchMessages,
  sendMessage,
  setConversationStarred,
  syncConversation,
  toggleReaction,
  unreadCount,
} from "../../lib/messages/server/message-service";
import { toSyncView } from "../../lib/messages/server/presenters";
import { listNotifications } from "../../lib/notifications/server/notification-service";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { setTeamAccountStatus } from "../../lib/team/server/team-service";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import { activateAllUsersWithSharedPassword } from "../../scripts/activate-all-users";
import { activateAdminWithCredential } from "../../scripts/bootstrap-admin";

const sharedPassword = "Password12345";

describe("messages channels, DMs, and activation membership", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, {
      migrationsPath: "prisma/migrations",
    });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("refuses createChannel from an executive", async () => {
    const people = await seedPeople(prisma);
    await expect(
      createChannel(prisma, {
        actor: asActor(people.e1),
        name: "general",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.NOT_ADMIN);
  });

  it("auto-adds every ACTIVE user and skips PENDING_ACTIVATION", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: " Shift Handoff ",
    });

    expect(channel.name).toBe("shift-handoff");
    const members = await prisma.conversationMember.findMany({
      where: { conversationId: channel.id },
      select: { userId: true },
    });
    expect(members.map((row) => row.userId).sort()).toEqual(
      [people.admin.id, people.e1.id, people.e2.id].sort(),
    );
    expect(members.map((row) => row.userId)).not.toContain(people.p1.id);
    await expect(
      prisma.auditLog.findFirst({
        where: { action: "MESSAGES_CHANNEL_CREATED" },
      }),
    ).resolves.toMatchObject({
      actorId: people.admin.id,
      targetId: people.admin.id,
      details: { conversationId: channel.id, name: "shift-handoff" },
    });
  });

  it("returns conversation members in sync payloads", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const channel = await createChannel(prisma, {
      actor: admin,
      name: "sync-members",
    });

    const payload = await syncConversation(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      afterUpdatedAt: new Date("1970-01-01T00:00:00.000Z"),
      afterId: "",
    });
    expect(payload.members.map((member) => member.id).sort()).toEqual(
      [people.admin.id, people.e1.id, people.e2.id].sort(),
    );
    await expect(
      listConversationMembers(prisma, {
        actor: asActor(people.e1),
        conversationId: channel.id,
      }),
    ).resolves.toEqual(payload.members);
  });

  it("lets an admin manage channel templates and returns them in sync", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const channel = await createChannel(prisma, {
      actor: admin,
      name: "template-channel",
    });

    const created = await createChannelTemplate(prisma, {
      actor: admin,
      conversationId: channel.id,
      title: "Shift Handoff",
      body: "Handing off to the next shift.",
    });
    expect(created).toEqual([
      {
        id: expect.any(String),
        title: "shift-handoff",
        body: "Handing off to the next shift.",
      },
    ]);

    await expect(
      createChannelTemplate(prisma, {
        actor: admin,
        conversationId: channel.id,
        title: "shift-handoff",
        body: "Duplicate title",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.TEMPLATE_TITLE_TAKEN);

    await expect(
      createChannelTemplate(prisma, {
        actor: asActor(people.e1),
        conversationId: channel.id,
        title: "exec-template",
        body: "Should fail",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.NOT_ADMIN);

    const payload = await syncConversation(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      afterUpdatedAt: new Date("1970-01-01T00:00:00.000Z"),
      afterId: "",
    });
    expect(payload.templates).toEqual(created);
    expect(toSyncView(payload, people.e1.id).templates).toEqual(created);

    const templateId = created[0]!.id;
    const remaining = await deleteChannelTemplate(prisma, {
      actor: admin,
      conversationId: channel.id,
      templateId,
    });
    expect(remaining).toEqual([]);

    const afterDelete = await syncConversation(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      afterUpdatedAt: new Date("1970-01-01T00:00:00.000Z"),
      afterId: "",
    });
    expect(afterDelete.templates).toEqual([]);
  });

  it("rejects a duplicate channel name including archived names", async () => {
    const people = await seedPeople(prisma);
    const actor = asActor(people.admin);
    const first = await createChannel(prisma, { actor, name: "general" });
    await expect(
      createChannel(prisma, { actor, name: "General" }),
    ).rejects.toThrow(MESSAGES_ERRORS.NAME_TAKEN);

    await archiveChannel(prisma, {
      actor,
      conversationId: first.id,
    });
    await expect(
      createChannel(prisma, { actor, name: "general" }),
    ).rejects.toThrow(MESSAGES_ERRORS.NAME_TAKEN);
  });

  it("sets archivedAt when an Admin archives a channel", async () => {
    const people = await seedPeople(prisma);
    const actor = asActor(people.admin);
    const channel = await createChannel(prisma, { actor, name: "old-news" });
    const archived = await archiveChannel(prisma, {
      actor,
      conversationId: channel.id,
    });

    expect(archived.archivedAt).toBeInstanceOf(Date);
    await expect(
      prisma.conversation.findUnique({ where: { id: channel.id } }),
    ).resolves.toMatchObject({ archivedAt: expect.any(Date) });
    await expect(
      prisma.auditLog.findFirst({
        where: { action: "MESSAGES_CHANNEL_ARCHIVED" },
      }),
    ).resolves.toMatchObject({
      actorId: people.admin.id,
      targetId: people.admin.id,
    });
  });

  it("opens the same DM for a pair from either side", async () => {
    const people = await seedPeople(prisma);
    const first = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    const second = await openDirectMessage(prisma, {
      actor: asActor(people.e2),
      otherUserId: people.e1.id,
    });

    expect(second.id).toBe(first.id);
    expect(first.type).toBe("DIRECT");
    const members = await prisma.conversationMember.findMany({
      where: { conversationId: first.id },
      select: { userId: true },
    });
    expect(members.map((row) => row.userId).sort()).toEqual(
      [people.e1.id, people.e2.id].sort(),
    );
  });

  it("applies Admin channel stars as defaults and keeps personal overrides", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const channel = await createChannel(prisma, {
      actor: admin,
      name: "priority-updates",
    });

    await setConversationStarred(prisma, {
      actor: admin,
      conversationId: channel.id,
      starred: true,
    });

    const inherited = await listRail(prisma, { actor: asActor(people.e1) });
    expect(inherited.find((item) => item.id === channel.id)).toMatchObject({
      starred: true,
      defaultStarred: true,
      otherUserId: null,
    });

    await setConversationStarred(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      starred: false,
    });
    const e1Rail = await listRail(prisma, { actor: asActor(people.e1) });
    const e2Rail = await listRail(prisma, { actor: asActor(people.e2) });
    expect(e1Rail.find((item) => item.id === channel.id)).toMatchObject({
      starred: false,
      defaultStarred: true,
    });
    expect(e2Rail.find((item) => item.id === channel.id)).toMatchObject({
      starred: true,
      defaultStarred: true,
    });

    await expect(
      prisma.auditLog.findFirst({
        where: { action: "MESSAGES_CHANNEL_STAR_DEFAULT_CHANGED" },
      }),
    ).resolves.toMatchObject({
      actorId: people.admin.id,
      details: { conversationId: channel.id, defaultStarred: true },
    });
  });

  it("keeps direct-message stars personal and exposes the other user", async () => {
    const people = await seedPeople(prisma);
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    await setConversationStarred(prisma, {
      actor: asActor(people.e1),
      conversationId: dm.id,
      starred: true,
    });

    const e1Rail = await listRail(prisma, { actor: asActor(people.e1) });
    const e2Rail = await listRail(prisma, { actor: asActor(people.e2) });
    expect(e1Rail.find((item) => item.id === dm.id)).toMatchObject({
      starred: true,
      defaultStarred: false,
      otherUserId: people.e2.id,
    });
    expect(e2Rail.find((item) => item.id === dm.id)).toMatchObject({
      starred: false,
      defaultStarred: false,
      otherUserId: people.e1.id,
    });
  });

  it("rejects a DM with yourself", async () => {
    const people = await seedPeople(prisma);
    await expect(
      openDirectMessage(prisma, {
        actor: asActor(people.e1),
        otherUserId: people.e1.id,
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.INVALID_DM);
  });

  it("adds an activated pending user to open channels only", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const open = await createChannel(prisma, { actor: admin, name: "general" });
    const archived = await createChannel(prisma, {
      actor: admin,
      name: "old",
    });
    await archiveChannel(prisma, {
      actor: admin,
      conversationId: archived.id,
    });
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });

    await activateAllUsersWithSharedPassword(prisma, sharedPassword);

    const memberships = await prisma.conversationMember.findMany({
      where: { userId: people.p1.id },
      select: { conversationId: true },
    });
    const ids = memberships.map((row) => row.conversationId);
    expect(ids).toContain(open.id);
    expect(ids).not.toContain(archived.id);
    expect(ids).not.toContain(dm.id);
  });

  it("lists other ACTIVE people for the picker", async () => {
    const people = await seedPeople(prisma);
    await expect(
      listPeople(prisma, { actor: asActor(people.admin) }),
    ).resolves.toEqual([
      { id: people.e1.id, name: people.e1.name, employeeId: "2001" },
      { id: people.e2.id, name: people.e2.name, employeeId: "2002" },
    ]);
  });

  it("does not list another pair's DM on the Admin rail", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const channel = await createChannel(prisma, {
      actor: admin,
      name: "general",
    });
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });

    const rail = await listRail(prisma, { actor: admin });
    expect(rail.map((item) => item.id)).toContain(channel.id);
    expect(rail.map((item) => item.id)).not.toContain(dm.id);
    expect(rail.find((item) => item.id === channel.id)).toMatchObject({
      type: "CHANNEL",
      title: "#general",
      archived: false,
    });

    const executiveRail = await listRail(prisma, { actor: asActor(people.e1) });
    expect(executiveRail.map((item) => item.id)).toContain(dm.id);
    expect(executiveRail.find((item) => item.id === dm.id)).toMatchObject({
      type: "DIRECT",
      title: people.e2.name,
      archived: false,
    });
  });

  it("adds a re-enabled user to open channels via setTeamAccountStatus", async () => {
    const people = await seedPeople(prisma);
    await prisma.credential.create({
      data: { userId: people.e2.id, passwordHash: "unused-hash" },
    });
    await setTeamAccountStatus(prisma, {
      actorId: people.admin.id,
      employeeId: people.e2.employeeId,
      nextStatus: "DISABLED",
    });
    const later = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "after-disable",
    });
    await expect(
      prisma.conversationMember.findUnique({
        where: {
          conversationId_userId: {
            conversationId: later.id,
            userId: people.e2.id,
          },
        },
      }),
    ).resolves.toBeNull();

    await setTeamAccountStatus(prisma, {
      actorId: people.admin.id,
      employeeId: people.e2.employeeId,
      nextStatus: "ACTIVE",
    });
    await expect(
      prisma.conversationMember.findUnique({
        where: {
          conversationId_userId: {
            conversationId: later.id,
            userId: people.e2.id,
          },
        },
      }),
    ).resolves.toMatchObject({ userId: people.e2.id });
  });

  it("adds a bootstrapped Admin to existing open channels", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "ops",
    });
    await prisma.conversationMember.delete({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.admin.id,
        },
      },
    });
    await prisma.user.update({
      where: { id: people.admin.id },
      data: { accountStatus: "PENDING_ACTIVATION" },
    });

    await activateAdminWithCredential(
      prisma,
      people.admin.id,
      "bootstrap-hash",
    );
    await expect(
      prisma.conversationMember.findUnique({
        where: {
          conversationId_userId: {
            conversationId: channel.id,
            userId: people.admin.id,
          },
        },
      }),
    ).resolves.toMatchObject({ userId: people.admin.id });
  });

  it("marks the channel unread for E1 after someone else sends, not for the author", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "  shift notes  ",
    });

    expect(sent.body).toBe("shift notes");
    const author = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.admin.id,
        },
      },
    });
    expect(author).toMatchObject({
      lastReadAt: expect.any(Date),
      lastReadMessageId: sent.id,
    });

    const e1Rail = await listRail(prisma, { actor: asActor(people.e1) });
    expect(e1Rail.find((item) => item.id === channel.id)).toMatchObject({
      unread: true,
    });
    const authorRail = await listRail(prisma, { actor: asActor(people.admin) });
    expect(authorRail.find((item) => item.id === channel.id)).toMatchObject({
      unread: false,
    });
  });

  it("rejects an empty trimmed body and a body over 8000 characters", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor: asActor(people.admin),
        conversationId: channel.id,
        body: "   ",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.BODY_REQUIRED);
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor: asActor(people.admin),
        conversationId: channel.id,
        body: "a".repeat(MAX_MESSAGE_CHARS + 1),
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.BODY_TOO_LONG);
  });

  it("creates ALL mentions for every member except the author on @all", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "please read @all",
    });

    const mentions = await prisma.conversationMention.findMany({
      where: { messageId: sent.id },
    });
    expect(
      mentions
        .filter((row) => row.kind === "ALL")
        .map((row) => row.userId)
        .sort(),
    ).toEqual([people.e1.id, people.e2.id].sort());
    expect(mentions.map((row) => row.userId)).not.toContain(people.admin.id);

    const e1Member = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.e1.id,
        },
      },
    });
    const authorMember = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.admin.id,
        },
      },
    });
    expect(e1Member?.mentionedAt).toBeInstanceOf(Date);
    expect(authorMember?.mentionedAt).toBeNull();
    const [e1Notifications, e2Notifications, authorNotifications] =
      await Promise.all([
        listNotifications(prisma, people.e1.id),
        listNotifications(prisma, people.e2.id),
        listNotifications(prisma, people.admin.id),
      ]);
    expect(e1Notifications).toEqual([
      expect.objectContaining({ title: "You were mentioned in #general" }),
    ]);
    expect(e2Notifications).toEqual([
      expect.objectContaining({ title: "You were mentioned in #general" }),
    ]);
    expect(authorNotifications).toEqual([]);
  });

  it("notifies a member mentioned by employeeId @2002", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "please check @2002",
    });

    await expect(
      prisma.conversationMention.findMany({ where: { messageId: sent.id } }),
    ).resolves.toEqual([
      expect.objectContaining({
        userId: people.e2.id,
        kind: "USER",
      }),
    ]);
    const e2Member = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.e2.id,
        },
      },
    });
    expect(e2Member?.mentionedAt).toBeInstanceOf(Date);
    await expect(listNotifications(prisma, people.e2.id)).resolves.toEqual([
      expect.objectContaining({
        title: "You were mentioned in #general",
        body: expect.stringContaining("please check @2002"),
      }),
    ]);
    await expect(listNotifications(prisma, people.e1.id)).resolves.toEqual([]);
  });
  it("creates no ALL mentions for @all in a thread reply", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const root = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "root",
    });
    const reply = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "thread @all",
      parentId: root.id,
    });

    expect(reply.parentId).toBe(root.id);
    await expect(
      prisma.conversationMention.findMany({
        where: { messageId: reply.id, kind: "ALL" },
      }),
    ).resolves.toEqual([]);
  });

  it("creates no ALL mentions for @all in a DM", async () => {
    const people = await seedPeople(prisma);
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: dm.id,
      body: "hey @all",
    });

    await expect(
      prisma.conversationMention.findMany({
        where: { messageId: sent.id, kind: "ALL" },
      }),
    ).resolves.toEqual([]);
  });

  it("rejects a thread reply on a DM", async () => {
    const people = await seedPeople(prisma);
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    const root = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: dm.id,
      body: "hello",
    });
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor: asActor(people.e2),
        conversationId: dm.id,
        body: "thread",
        parentId: root.id,
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.THREAD_NOT_ALLOWED);
  });

  it("rejects a thread reply to a reply", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const root = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "root",
    });
    const reply = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "reply",
      parentId: root.id,
    });
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor: asActor(people.e2),
        conversationId: channel.id,
        body: "nested",
        parentId: reply.id,
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.THREAD_PARENT);
  });

  it("rejects a quote from another conversation", async () => {
    const people = await seedPeople(prisma);
    const admin = asActor(people.admin);
    const source = await createChannel(prisma, { actor: admin, name: "alpha" });
    const dest = await createChannel(prisma, { actor: admin, name: "beta" });
    const original = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: admin,
      conversationId: source.id,
      body: "original",
    });
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor: admin,
        conversationId: dest.id,
        body: "quoting",
        quotedMessageId: original.id,
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.QUOTE_MISMATCH);
  });

  it("rejects edit by a non-author and sets editedAt for the author", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "draft",
    });
    await expect(
      editMessage(prisma, {
        actor: asActor(people.e2),
        messageId: sent.id,
        body: "hijack",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.CANNOT_EDIT);

    const edited = await editMessage(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
      body: "final",
    });
    expect(edited.body).toBe("final");
    expect(edited.editedAt).toBeInstanceOf(Date);
  });

  it("tombstones when the author deletes and does not write that audit", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "remove me",
    });
    const tombstone = await deleteMessage(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
    });

    expect(tombstone).toMatchObject({
      id: sent.id,
      body: "",
      deletedAt: expect.any(Date),
    });
    await expect(
      prisma.conversationMessage.findUnique({ where: { id: sent.id } }),
    ).resolves.toMatchObject({ body: "", deletedAt: expect.any(Date) });
    await expect(
      prisma.auditLog.findFirst({
        where: { action: "MESSAGES_MESSAGE_DELETED" },
      }),
    ).resolves.toBeNull();
  });

  it("lets Admin tombstone E1's message and audits the author", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "off topic",
    });
    const tombstone = await deleteMessage(prisma, {
      actor: asActor(people.admin),
      messageId: sent.id,
    });

    expect(tombstone).toMatchObject({ body: "", deletedAt: expect.any(Date) });
    await expect(
      prisma.auditLog.findFirst({
        where: { action: "MESSAGES_MESSAGE_DELETED" },
      }),
    ).resolves.toMatchObject({
      actorId: people.admin.id,
      targetId: people.e1.id,
    });
  });

  it("rejects send into an archived channel", async () => {
    const people = await seedPeople(prisma);
    const actor = asActor(people.admin);
    const channel = await createChannel(prisma, { actor, name: "old-news" });
    await archiveChannel(prisma, { actor, conversationId: channel.id });
    await expect(
      sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
        actor,
        conversationId: channel.id,
        body: "too late",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.ARCHIVED);
  });

  it("clears unread and mentionedAt on markRead", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, new MemoryObjectStore(), new MemoryAntivirus("CLEAN"), {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "please check @2001",
    });

    const before = await listRail(prisma, { actor: asActor(people.e1) });
    expect(before.find((item) => item.id === channel.id)).toMatchObject({
      unread: true,
      mentioned: true,
    });

    await markRead(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
    });

    const after = await listRail(prisma, { actor: asActor(people.e1) });
    expect(after.find((item) => item.id === channel.id)).toMatchObject({
      unread: false,
      mentioned: false,
    });
    const member = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: channel.id,
          userId: people.e1.id,
        },
      },
    });
    expect(member).toMatchObject({
      lastReadMessageId: sent.id,
      mentionedAt: null,
      lastReadAt: expect.any(Date),
    });
  });

  it("attaches a CLEAN pdf and denies download to a ticket assignee who is not a member", async () => {
    const people = await seedPeople(prisma);
    const store = new MemoryObjectStore();
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    const sent = await sendMessage(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: dm.id,
        body: "",
        files: [
          {
            fileName: "error.pdf",
            mimeType: "application/pdf",
            body: Buffer.from("%PDF-clean"),
          },
        ],
      },
    );

    const attachment = await prisma.conversationAttachment.findFirst({
      where: { messageId: sent.id },
    });
    expect(attachment).toMatchObject({
      fileName: "error.pdf",
      mimeType: "application/pdf",
      scanStatus: "CLEAN",
    });
    expect(attachment?.objectKey).toMatch(
      new RegExp(`^messages/${dm.id}/`),
    );
    await expect(
      signedMessageDownloadUrl(prisma, store, {
        actor: asActor(people.e1),
        attachmentId: attachment!.id,
      }),
    ).resolves.toContain(`/api/messages/attachments/${attachment!.id}`);

    const e3 = await prisma.user.create({
      data: {
        employeeId: "2004",
        name: "Ezra Extra",
        designation: "CS Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
      },
    });
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-msg-acl" },
    });
    const { ticket } = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-msg-acl",
      gmailMessageId: "m-msg-acl",
      subject: "Attachment",
      customerEmail: "ada@example.com",
      fromAddress: "ada@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "See attached",
      sentAt: new Date(),
    });
    await prisma.ticketAssignment.create({
      data: { ticketId: ticket.id, assigneeId: e3.id },
    });

    await expect(
      signedMessageDownloadUrl(prisma, store, {
        actor: asActor(e3),
        attachmentId: attachment!.id,
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.NOT_MEMBER);
  });

  it("loads CLEAN image attachment bytes for conversation members", async () => {
    const people = await seedPeople(prisma);
    const store = new MemoryObjectStore();
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "image-preview",
    });
    const pngBody = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const sent = await sendMessage(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "screenshot",
        files: [
          {
            fileName: "Executive Page Routing.drawio.png",
            mimeType: "image/png",
            body: pngBody,
          },
        ],
      },
    );
    const attachment = await prisma.conversationAttachment.findFirst({
      where: { messageId: sent.id },
    });
    expect(attachment?.mimeType).toBe("image/png");
    const loaded = await loadMessageAttachment(prisma, store, {
      actor: asActor(people.e1),
      attachmentId: attachment!.id,
    });
    expect(loaded.body.equals(pngBody)).toBe(true);
    await expect(
      signedMessageDownloadUrl(prisma, store, {
        actor: asActor(people.e1),
        attachmentId: attachment!.id,
      }),
    ).resolves.toBe(`/api/messages/attachments/${attachment!.id}`);
  });

  it("accepts non-image file types for download-only attachments", async () => {
    const people = await seedPeople(prisma);
    const store = new MemoryObjectStore();
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "files",
    });
    const body = Buffer.from("PK\x03\x04");
    const sent = await sendMessage(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "spreadsheet",
        files: [
          {
            fileName: "report.xlsx",
            mimeType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            body,
          },
        ],
      },
    );
    const attachment = await prisma.conversationAttachment.findFirst({
      where: { messageId: sent.id },
    });
    expect(attachment).toMatchObject({
      fileName: "report.xlsx",
      scanStatus: "CLEAN",
    });
    const loaded = await loadMessageAttachment(prisma, store, {
      actor: asActor(people.e1),
      attachmentId: attachment!.id,
    });
    expect(loaded.body.equals(body)).toBe(true);
  });

  it("does not create a ConversationMessage when a file is INFECTED", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    await expect(
      sendMessage(
        prisma,
        new MemoryObjectStore(),
        new MemoryAntivirus("INFECTED"),
        {
          actor: asActor(people.admin),
          conversationId: channel.id,
          body: "please see attached",
          files: [
            {
              fileName: "payload.pdf",
              mimeType: "application/pdf",
              body: Buffer.from("infected"),
            },
          ],
        },
      ),
    ).rejects.toThrow(MESSAGES_ERRORS.ATTACHMENT);
    await expect(prisma.conversationMessage.count()).resolves.toBe(0);
  });

  it("does not store CLEAN files when a quote comes from another conversation", async () => {
    const people = await seedPeople(prisma);
    const store = new MemoryObjectStore();
    const admin = asActor(people.admin);
    const source = await createChannel(prisma, { actor: admin, name: "alpha" });
    const dest = await createChannel(prisma, { actor: admin, name: "beta" });
    const original = await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: admin,
        conversationId: source.id,
        body: "original",
      },
    );

    await expect(
      sendMessage(prisma, store, new MemoryAntivirus("CLEAN"), {
        actor: admin,
        conversationId: dest.id,
        body: "quoting",
        quotedMessageId: original.id,
        files: [
          {
            fileName: "error.pdf",
            mimeType: "application/pdf",
            body: Buffer.from("%PDF-clean"),
          },
        ],
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.QUOTE_MISMATCH);

    await expect(
      prisma.conversationMessage.count({ where: { conversationId: dest.id } }),
    ).resolves.toBe(0);
    expect(
      [...store.objects.keys()].filter((key) => key.startsWith("private:")),
    ).toEqual([]);
  });

  it("toggles a reaction off on the second click", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "ready",
      },
    );

    const first = await toggleReaction(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
      emoji: "👍",
    });
    await expect(
      prisma.conversationReaction.count({ where: { messageId: sent.id } }),
    ).resolves.toBe(1);
    expect(first.updatedAt.getTime()).toBeGreaterThanOrEqual(
      sent.updatedAt.getTime(),
    );

    await toggleReaction(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
      emoji: "👍",
    });
    await expect(
      prisma.conversationReaction.count({ where: { messageId: sent.id } }),
    ).resolves.toBe(0);
  });

  it("forwards CLEAN attachments by objectKey and hides the copy from Admin search", async () => {
    const people = await seedPeople(prisma);
    const store = new MemoryObjectStore();
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "handoff notes",
        files: [
          {
            fileName: "notes.pdf",
            mimeType: "application/pdf",
            body: Buffer.from("%PDF-notes"),
          },
        ],
      },
    );
    const original = await prisma.conversationAttachment.findFirstOrThrow({
      where: { messageId: sent.id },
    });

    const forwarded = await forwardMessage(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
      destinationUserId: people.e2.id,
      note: "please-review-forwarded",
    });
    expect(forwarded.forwardedFromId).toBe(sent.id);
    expect(forwarded.parentId).toBeNull();
    const copy = await prisma.conversationAttachment.findFirstOrThrow({
      where: { messageId: forwarded.id },
    });
    expect(copy.objectKey).toBe(original.objectKey);
    expect(copy.scanStatus).toBe("CLEAN");

    const adminHits = await searchMessages(prisma, {
      actor: asActor(people.admin),
      query: "please-review-forwarded",
    });
    expect(adminHits.map((hit) => hit.messageId)).not.toContain(forwarded.id);
  });

  it("searches channel text for both members and excludes another pair's DM from Admin", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "alpha-unique-phrase",
      },
    );
    const dm = await openDirectMessage(prisma, {
      actor: asActor(people.e1),
      otherUserId: people.e2.id,
    });
    await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: dm.id,
        body: "alpha-unique-phrase",
      },
    );

    const e1Hits = await searchMessages(prisma, {
      actor: asActor(people.e1),
      query: "alpha-unique-phrase",
    });
    const e2Hits = await searchMessages(prisma, {
      actor: asActor(people.e2),
      query: "alpha-unique-phrase",
    });
    const adminHits = await searchMessages(prisma, {
      actor: asActor(people.admin),
      query: "alpha-unique-phrase",
    });

    expect(e1Hits.some((hit) => hit.conversationId === channel.id)).toBe(true);
    expect(e2Hits.some((hit) => hit.conversationId === channel.id)).toBe(true);
    expect(
      e1Hits.find((hit) => hit.conversationId === channel.id),
    ).toMatchObject({
      conversationTitle: "#general",
      snippet: expect.stringContaining("alpha-unique-phrase"),
    });
    expect(adminHits.some((hit) => hit.conversationId === channel.id)).toBe(
      true,
    );
    expect(adminHits.some((hit) => hit.conversationId === dm.id)).toBe(false);
  });

  it("hydrates a quoted original that sits outside the sync cursor window", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const original = await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "quoted original",
      },
    );
    const quoting = await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e2),
        conversationId: channel.id,
        body: "replying with a quote",
        quotedMessageId: original.id,
      },
    );

    const payload = await syncConversation(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      afterUpdatedAt: quoting.createdAt,
      afterId: original.id,
    });

    expect(payload.messages.map((message) => message.id)).toContain(quoting.id);
    expect(payload.messages.map((message) => message.id)).not.toContain(
      original.id,
    );
    expect(payload.quotes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: original.id,
          body: "quoted original",
          deletedAt: null,
        }),
      ]),
    );

    const view = toSyncView(payload, people.e1.id);
    expect(view.messages.map((message) => message.id)).toContain(quoting.id);
    expect(view.messages.map((message) => message.id)).not.toContain(
      original.id,
    );
    expect(view.messages.find((message) => message.id === quoting.id)?.quoted).toEqual(
      {
        id: original.id,
        authorName: people.e1.name,
        body: "quoted original",
        deleted: false,
      },
    );
  });

  it("syncs an edited message when the cursor is the original createdAt", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e1),
        conversationId: channel.id,
        body: "draft",
      },
    );
    await editMessage(prisma, {
      actor: asActor(people.e1),
      messageId: sent.id,
      body: "final",
    });

    const payload = await syncConversation(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      afterUpdatedAt: sent.createdAt,
      afterId: sent.id,
    });
    expect(payload.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: sent.id,
          body: "final",
          author: { name: people.e1.name, employeeId: "2001" },
          replyCount: 0,
        }),
      ]),
    );
    expect(payload.viewer).toEqual({
      lastReadAt: expect.any(Date),
      mentionedAt: null,
    });
  });

  it("returns unreadCount 1 after E2 sends to a channel E1 has not opened", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    await sendMessage(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("CLEAN"),
      {
        actor: asActor(people.e2),
        conversationId: channel.id,
        body: "shift notes",
      },
    );

    await expect(
      unreadCount(prisma, { actor: asActor(people.e1) }),
    ).resolves.toBe(1);
  });
});

async function seedPeople(prisma: PrismaClient) {
  const admin = await prisma.user.create({
    data: {
      employeeId: "1001",
      name: "Ada Admin",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
    },
  });
  const e1 = await prisma.user.create({
    data: {
      employeeId: "2001",
      name: "Eli Exec",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const e2 = await prisma.user.create({
    data: {
      employeeId: "2002",
      name: "Eve Exec",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const p1 = await prisma.user.create({
    data: {
      employeeId: "2003",
      name: "Pat Pending",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "PENDING_ACTIVATION",
    },
  });
  return { admin, e1, e2, p1 };
}

function asActor(user: { id: string; role: "ADMIN" | "CS_EXECUTIVE" }) {
  return { id: user.id, role: user.role };
}
