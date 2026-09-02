import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  clockIn,
  signOff,
} from "../../lib/attendance/server/attendance-service";
import { setAvailability } from "../../lib/availability/server/availability-service";
import {
  createLeaveRequest,
  reviewLeaveRequest,
} from "../../lib/leave/server/leave-service";
import { listPresenceStatuses } from "../../lib/presence/server/presence-service";
import {
  assignRosterSlot as assignRosterSlotAt,
  startCurrentWeek,
} from "../../lib/roster/server/roster-service";
import {
  createAuthSession,
  revokeAllAuthSessions,
} from "../../lib/auth/sessions";

const tempPassword = "TempPassw0rd12";
const midMorning = new Date("2026-08-17T04:00:00.000Z");
const beforeMorning = new Date("2026-08-17T00:59:00.000Z");
const onTime = new Date("2026-08-17T01:05:00.000Z");
const overnight = new Date("2026-08-17T19:00:00.000Z");

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now: onTime });
}

describe("live presence statuses", () => {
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

  it("maps Present executives to Online, Busy, or On Break", async () => {
    const { executive } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, executive.id, onTime);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "ONLINE",
    });

    await setAvailability(prisma, {
      actorId: executive.id,
      status: "BUSY",
      now: midMorning,
    });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "BUSY",
    });

    await setAvailability(prisma, {
      actorId: executive.id,
      status: "ON_BREAK",
      now: midMorning,
    });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "ON_BREAK",
    });
  });

  it("treats a Present executive without an open interval as Online", async () => {
    const { executive } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, executive.id, onTime);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await prisma.availabilityInterval.updateMany({
      where: { userId: executive.id, endedAt: null },
      data: { endedAt: midMorning },
    });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "ONLINE",
    });
  });

  it("marks a signed-in rostered executive Absent only while their shift is running", async () => {
    const { executive } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, executive.id, beforeMorning);
    expect(await listPresenceStatuses(prisma, beforeMorning)).toEqual({
      [executive.id]: "IDLE",
    });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "ABSENT",
    });
  });

  it("marks a signed-in executive Idle outside their assigned shift", async () => {
    const { executive } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, executive.id, beforeMorning);

    expect(await listPresenceStatuses(prisma, beforeMorning)).toEqual({
      [executive.id]: "IDLE",
    });
  });

  it("marks a signed-in executive Idle when they have no roster assignment", async () => {
    const executive = await prisma.user.create({
      data: {
        employeeId: "1513",
        name: "Unrostered Executive",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
      },
    });
    await createAuthSession(prisma, executive.id, beforeMorning);

    expect(await listPresenceStatuses(prisma, beforeMorning)).toEqual({
      [executive.id]: "IDLE",
    });
  });

  it("shows Idle after sign-off while they remain logged in, and hides approved leave", async () => {
    const { admin, executive } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, executive.id, onTime);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await signOff(prisma, { actorId: executive.id, now: midMorning });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [executive.id]: "IDLE",
    });

    const onLeave = await prisma.user.create({
      data: {
        employeeId: "1512",
        name: "On Leave",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
        credential: {
          create: {
            passwordHash: await argon2.hash(tempPassword, {
              type: argon2.argon2id,
              memoryCost: 65_536,
              timeCost: 3,
              parallelism: 4,
            }),
          },
        },
      },
    });
    const week = await prisma.rosterWeek.findFirstOrThrow();
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: onLeave.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    const leave = await createLeaveRequest(prisma, {
      actorId: onLeave.id,
      leaveType: "CASUAL",
      startDate: "2026-08-17",
      endDate: "2026-08-17",
      reason: "Clinic",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: leave.id,
      decision: "APPROVED",
    });
    const statuses = await listPresenceStatuses(prisma, midMorning);
    expect(statuses[executive.id]).toBe("IDLE");
    expect(statuses[onLeave.id]).toBeUndefined();
  });

  it("keeps overnight Night as Absent until clock-in when they are signed in", async () => {
    const { executive } = await seedRostered(prisma, "shift-night");
    await createAuthSession(prisma, executive.id, overnight);
    expect(await listPresenceStatuses(prisma, overnight)).toEqual({
      [executive.id]: "ABSENT",
    });
  });

  it("shows Admins as Online while they have an active session", async () => {
    const { admin } = await seedRostered(prisma, "shift-morning");
    await createAuthSession(prisma, admin.id, midMorning);
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [admin.id]: "ONLINE",
    });

    await revokeAllAuthSessions(prisma, admin.id, midMorning);
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({});
  });

  it("marks a newly signed-in Admin Online without Present or availability", async () => {
    const passwordHash = await argon2.hash(tempPassword, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 4,
    });
    const admin = await prisma.user.create({
      data: {
        employeeId: "2099",
        name: "Standalone Admin",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "ACTIVE",
        credential: { create: { passwordHash } },
      },
    });
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({});
    await createAuthSession(prisma, admin.id, midMorning);
    expect(await listPresenceStatuses(prisma, midMorning)).toEqual({
      [admin.id]: "ONLINE",
    });
  });
});

async function seedRostered(
  prisma: PrismaClient,
  shiftId: "shift-morning" | "shift-night",
) {
  const passwordHash = await argon2.hash(tempPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  const admin = await prisma.user.create({
    data: {
      employeeId: "2061",
      name: "Admin User",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const executive = await prisma.user.create({
    data: {
      employeeId: "1510",
      name: "CS Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const week = await startCurrentWeek(prisma, {
    actorId: admin.id,
    now: onTime,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: executive.id,
    shiftId,
    workDate: "2026-08-17",
  });
  return { admin, executive };
}
