import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { MAX_MESSAGE_CHARS, MESSAGES_ERRORS } from "../../lib/messages/domain";
import {
  archiveChannel,
  createChannel,
  deleteMessage,
  editMessage,
  listPeople,
  listRail,
  markRead,
  openDirectMessage,
  sendMessage,
} from "../../lib/messages/server/message-service";
import { setTeamAccountStatus } from "../../lib/team/server/team-service";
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
    const sent = await sendMessage(prisma, {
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
      sendMessage(prisma, {
        actor: asActor(people.admin),
        conversationId: channel.id,
        body: "   ",
      }),
    ).rejects.toThrow(MESSAGES_ERRORS.BODY_REQUIRED);
    await expect(
      sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
  });

  it("notifies a member mentioned by employeeId @2002", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const sent = await sendMessage(prisma, {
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
  });

  it("creates no ALL mentions for @all in a thread reply", async () => {
    const people = await seedPeople(prisma);
    const channel = await createChannel(prisma, {
      actor: asActor(people.admin),
      name: "general",
    });
    const root = await sendMessage(prisma, {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "root",
    });
    const reply = await sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
    const root = await sendMessage(prisma, {
      actor: asActor(people.e1),
      conversationId: dm.id,
      body: "hello",
    });
    await expect(
      sendMessage(prisma, {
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
    const root = await sendMessage(prisma, {
      actor: asActor(people.admin),
      conversationId: channel.id,
      body: "root",
    });
    const reply = await sendMessage(prisma, {
      actor: asActor(people.e1),
      conversationId: channel.id,
      body: "reply",
      parentId: root.id,
    });
    await expect(
      sendMessage(prisma, {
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
    const original = await sendMessage(prisma, {
      actor: admin,
      conversationId: source.id,
      body: "original",
    });
    await expect(
      sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
      sendMessage(prisma, {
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
    const sent = await sendMessage(prisma, {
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
