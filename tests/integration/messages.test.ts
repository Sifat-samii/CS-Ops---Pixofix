import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { MESSAGES_ERRORS } from "../../lib/messages/domain";
import {
  archiveChannel,
  createChannel,
  listPeople,
  listRail,
  openDirectMessage,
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
