import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { OVERTIME_ERRORS } from "../../lib/overtime/domain/errors";
import {
  assignOvertime,
  listOvertimeBoard,
  reviewOvertime,
} from "../../lib/overtime/server/overtime-service";
import { assignRosterSlot as assignRosterSlotAt, loadRosterBoard, startCurrentWeek } from "../../lib/roster/server/roster-service";

const tempPassword = "TempPassw0rd12";
const rosterTestNow = new Date("2026-08-17T06:00:00.000Z");

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now: rosterTestNow });
}

describe("overtime", () => {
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

  it("lets an Admin assign approved overtime and keeps the auto review queue empty", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const now = new Date("2026-08-17T06:00:00.000Z");

    await expect(
      assignOvertime(prisma, {
        actorId: executive.id,
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraHours: 2,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_ADMIN);

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: admin.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraHours: 2,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_EXECUTIVE_TARGET);

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraHours: 2.5,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_ROSTERED_THIS_WEEK);

    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    expect(
      (await listOvertimeBoard(prisma, { now })).assignments,
    ).toEqual([]);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });

    const boardWithSlot = await listOvertimeBoard(prisma, { now });
    expect(boardWithSlot.assignments).toEqual([
      expect.objectContaining({
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        shiftName: "Morning",
      }),
    ]);

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-evening",
        extraHours: 1,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_ROSTERED_THIS_WEEK);

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: executive.id,
        workDate: "2026-08-24",
        shiftId: "shift-morning",
        extraHours: 1,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_ROSTERED_THIS_WEEK);

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraHours: 1,
        now: new Date("2026-08-17T10:00:00.000Z"),
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.SHIFT_ENDED);

    const assigned = await assignOvertime(prisma, {
      actorId: admin.id,
      userId: executive.id,
      workDate: "2026-08-17",
      shiftId: "shift-morning",
      extraHours: 2.5,
      note: " Month-end close ",
      now,
    });
    expect(assigned).toEqual(
      expect.objectContaining({
        userId: executive.id,
        workDate: "2026-08-17",
        extraMinutes: 150,
        note: "Month-end close",
        source: "ASSIGNED",
        status: "APPROVED",
        reviewedById: null,
      }),
    );

    await expect(
      assignOvertime(prisma, {
        actorId: admin.id,
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraHours: 1,
        now,
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.DUPLICATE_ASSIGNED);

    await expect(
      reviewOvertime(prisma, {
        actorId: admin.id,
        entryId: assigned.id,
        decision: "APPROVED",
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_PENDING_AUTO);

    await expect(
      reviewOvertime(prisma, {
        actorId: admin.id,
        entryId: "missing-overtime",
        decision: "REJECTED",
      }),
    ).rejects.toThrow(OVERTIME_ERRORS.NOT_FOUND);

    const board = await listOvertimeBoard(prisma, { now });
    expect(board.pendingAuto).toEqual([]);
    expect(board.entries).toEqual([
      expect.objectContaining({
        id: assigned.id,
        source: "ASSIGNED",
        status: "APPROVED",
        extraMinutes: 150,
      }),
    ]);
  });

  it("exposes approved overtime hours on the current roster board", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const now = new Date("2026-08-17T06:00:00.000Z");
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    await assignOvertime(prisma, {
      actorId: admin.id,
      userId: executive.id,
      workDate: "2026-08-17",
      shiftId: "shift-morning",
      extraHours: 2.5,
      now,
    });
    await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date(Date.UTC(2026, 7, 17)),
        extraMinutes: 60,
        source: "AUTO",
        status: "PENDING",
        createdById: admin.id,
      },
    });

    const roster = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(roster.approvedOvertime).toEqual([
      {
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 150,
      },
    ]);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-evening",
      workDate: "2026-08-17",
    });
    expect(
      (await loadRosterBoard(prisma, { now, includeDrafts: true }))
        .approvedOvertime,
    ).toEqual([]);
  });

  it("shows pending auto overtime on the roster until Admin rejects it", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const now = new Date("2026-08-17T06:00:00.000Z");
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    const pending = await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date(Date.UTC(2026, 7, 17)),
        extraMinutes: 90,
        source: "AUTO",
        status: "PENDING",
        createdById: admin.id,
        shiftId: "shift-morning",
      },
    });

    expect(
      (await loadRosterBoard(prisma, { now, includeDrafts: true }))
        .approvedOvertime,
    ).toEqual([
      {
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 90,
      },
    ]);

    await reviewOvertime(prisma, {
      actorId: admin.id,
      entryId: pending.id,
      decision: "APPROVED",
    });
    expect(
      (await loadRosterBoard(prisma, { now, includeDrafts: true }))
        .approvedOvertime,
    ).toEqual([
      {
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 90,
      },
    ]);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-18",
    });
    const later = await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date(Date.UTC(2026, 7, 18)),
        extraMinutes: 60,
        source: "AUTO",
        status: "PENDING",
        createdById: admin.id,
        shiftId: "shift-morning",
      },
    });
    expect(
      (await loadRosterBoard(prisma, { now, includeDrafts: true }))
        .approvedOvertime,
    ).toEqual([
      {
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 90,
      },
      {
        userId: executive.id,
        workDate: "2026-08-18",
        shiftId: "shift-morning",
        extraMinutes: 60,
      },
    ]);

    await reviewOvertime(prisma, {
      actorId: admin.id,
      entryId: later.id,
      decision: "REJECTED",
    });
    expect(
      (await loadRosterBoard(prisma, { now, includeDrafts: true }))
        .approvedOvertime,
    ).toEqual([
      {
        userId: executive.id,
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 90,
      },
    ]);
  });

  it("lets an Admin approve or reject pending auto overtime", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const pending = await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date(Date.UTC(2026, 7, 16)),
        extraMinutes: 60,
        source: "AUTO",
        status: "PENDING",
        createdById: admin.id,
      },
    });

    const approved = await reviewOvertime(prisma, {
      actorId: admin.id,
      entryId: pending.id,
      decision: "APPROVED",
    });
    expect(approved.status).toBe("APPROVED");
    expect(approved.reviewedById).toBe(admin.id);
    expect(approved.reviewedAt).toBeInstanceOf(Date);

    const other = await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date(Date.UTC(2026, 7, 15)),
        extraMinutes: 90,
        source: "AUTO",
        status: "PENDING",
        createdById: admin.id,
      },
    });
    const rejected = await reviewOvertime(prisma, {
      actorId: admin.id,
      entryId: other.id,
      decision: "REJECTED",
      reviewNote: " Not extra hours ",
    });
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.reviewNote).toBe("Not extra hours");

    const board = await listOvertimeBoard(prisma);
    expect(board.pendingAuto).toEqual([]);
    expect(board.entries.map((row) => row.status)).toEqual([
      "APPROVED",
      "REJECTED",
    ]);
  });
});

async function seedPeople(prisma: PrismaClient) {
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
  return { admin, executive };
}
