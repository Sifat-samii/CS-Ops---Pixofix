import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { getAttendanceBoard } from "../../lib/attendance/server/attendance-service";
import { LEAVE_ERRORS } from "../../lib/leave/domain/errors";
import { HOLIDAY_ERRORS } from "../../lib/leave/domain/holidays";
import {
  createCompanyHoliday,
  createLeaveRequest,
  listLeaveBalances,
  reviewLeaveRequest,
  updateLeaveLimits,
} from "../../lib/leave/server/leave-service";
import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";
import {
  assignRosterSlot,
  createNextWeekDraft,
  createShift,
  loadRosterBoard,
  publishRosterWeek,
  removeShift,
  startCurrentWeek,
} from "../../lib/roster/server/roster-service";

const now = new Date("2026-08-17T06:00:00.000Z");
const tempPassword = "TempPassw0rd12";

describe("roster, leave, and attendance", () => {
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

  it("starts the current week, assigns a live slot, and hides drafts from executives", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    expect(week.status).toBe("PUBLISHED");
    expect(week.weekStart).toBe("2026-08-17");

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });

    await expect(
      assignRosterSlot(prisma, {
        actorId: admin.id,
        weekId: week.id,
        userId: admin.id,
        shiftId: "shift-morning",
        workDate: "2026-08-17",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.ADMIN_NOT_ROSTERABLE);

    const adminBoard = await loadRosterBoard(prisma, {
      now,
      includeDrafts: true,
    });
    expect(adminBoard.shifts).toEqual([
      expect.objectContaining({
        name: "Morning",
        startTime: "07:00",
        endTime: "15:00",
      }),
      expect.objectContaining({
        name: "Evening",
        startTime: "15:00",
        endTime: "23:00",
      }),
      expect.objectContaining({
        name: "Night",
        startTime: "23:00",
        endTime: "07:00",
      }),
    ]);
    expect(adminBoard.people.map((person) => person.role)).toEqual([
      "CS_EXECUTIVE",
    ]);
    expect(adminBoard.week?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-17",
      }),
    ]);

    const draft = await createNextWeekDraft(prisma, { actorId: admin.id, now });
    expect(draft.status).toBe("DRAFT");
    expect(draft.weekStart).toBe("2026-08-24");
    expect(draft.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        workDate: "2026-08-24",
        shiftId: "shift-morning",
      }),
    ]);

    const executiveBoard = await loadRosterBoard(prisma, {
      now,
      includeDrafts: false,
    });
    expect(executiveBoard.nextWeek).toBeNull();
    expect(executiveBoard.week?.status).toBe("PUBLISHED");
  });

  it("lets an Admin add a named shift type that appears as a board column", async () => {
    const { admin } = await seedPeople(prisma);
    await startCurrentWeek(prisma, { actorId: admin.id, now });

    const split = await createShift(prisma, {
      actorId: admin.id,
      name: " Split ",
      startTime: "10:00:00",
      endTime: "14:00",
    });
    expect(split).toEqual(
      expect.objectContaining({
        name: "Split",
        startTime: "10:00",
        endTime: "14:00",
      }),
    );

    const board = await loadRosterBoard(prisma, {
      now,
      includeDrafts: true,
    });
    expect(board.shifts.map((shift) => shift.name)).toEqual([
      "Morning",
      "Evening",
      "Night",
      "Split",
    ]);

    await expect(
      createShift(prisma, {
        actorId: admin.id,
        name: "Morning",
        startTime: "08:00",
        endTime: "12:00",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.DUPLICATE_SHIFT);
  });

  it("lets an Admin remove extra shift types but not Morning, Evening, or Night", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    const split = await createShift(prisma, {
      actorId: admin.id,
      name: "Split",
      startTime: "10:00",
      endTime: "14:00",
    });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: split.id,
      workDate: "2026-08-17",
    });

    await expect(
      removeShift(prisma, { actorId: admin.id, shiftId: "shift-morning" }),
    ).rejects.toThrow(ROSTER_ERRORS.BASE_SHIFT_LOCKED);
    await expect(
      removeShift(prisma, { actorId: admin.id, shiftId: "shift-evening" }),
    ).rejects.toThrow(ROSTER_ERRORS.BASE_SHIFT_LOCKED);
    await expect(
      removeShift(prisma, { actorId: admin.id, shiftId: "shift-night" }),
    ).rejects.toThrow(ROSTER_ERRORS.BASE_SHIFT_LOCKED);

    await removeShift(prisma, { actorId: admin.id, shiftId: split.id });

    const board = await loadRosterBoard(prisma, {
      now,
      includeDrafts: true,
    });
    expect(board.shifts.map((shift) => shift.name)).toEqual([
      "Morning",
      "Evening",
      "Night",
    ]);
    expect(board.week?.slots).toEqual([]);

    const restored = await createShift(prisma, {
      actorId: admin.id,
      name: "Split",
      startTime: "10:00",
      endTime: "14:00",
    });
    expect(restored.name).toBe("Split");
  });

  it("publishes the next-week draft and warns before rostering approved leave", async () => {
    const { admin, executive } = await seedPeople(prisma);
    await startCurrentWeek(prisma, { actorId: admin.id, now });
    const draft = await createNextWeekDraft(prisma, { actorId: admin.id, now });
    const published = await publishRosterWeek(prisma, {
      actorId: admin.id,
      weekId: draft.id,
    });
    expect(published.status).toBe("PUBLISHED");

    await expect(
      createLeaveRequest(prisma, {
        actorId: admin.id,
        leaveType: "CASUAL",
        startDate: "2026-08-18",
        endDate: "2026-08-18",
        reason: "Admin should not request",
      }),
    ).rejects.toThrow(LEAVE_ERRORS.ADMIN_CANNOT_REQUEST);

    const request = await createLeaveRequest(prisma, {
      actorId: executive.id,
      leaveType: "CASUAL",
      startDate: "2026-08-18",
      endDate: "2026-08-18",
      reason: "Family visit",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: request.id,
      decision: "APPROVED",
    });

    const current = await loadRosterBoard(prisma, { now, includeDrafts: true });
    await expect(
      assignRosterSlot(prisma, {
        actorId: admin.id,
        weekId: current.week!.id,
        userId: executive.id,
        shiftId: "shift-evening",
        workDate: "2026-08-18",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.LEAVE_CONFLICT);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: current.week!.id,
      userId: executive.id,
      shiftId: "shift-evening",
      workDate: "2026-08-18",
      acknowledgeLeaveConflict: true,
    });

    await expect(
      createLeaveRequest(prisma, {
        actorId: executive.id,
        leaveType: "SICK",
        startDate: "2026-08-18",
        endDate: "2026-08-19",
        reason: "Overlap",
      }),
    ).rejects.toThrow(LEAVE_ERRORS.OVERLAP);
  });

  it("suggests attendance from roster and approved leave", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    const leave = await createLeaveRequest(prisma, {
      actorId: executive.id,
      leaveType: "SICK",
      startDate: "2026-08-19",
      endDate: "2026-08-19",
      reason: "Fever",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: leave.id,
      decision: "APPROVED",
    });

    const monday = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now,
    });
    expect(monday.rows.map((row) => row.userId)).toEqual([executive.id]);
    expect(monday.rows.find((row) => row.userId === executive.id)).toMatchObject({
      status: "ABSENT",
      suggestedStatus: "ABSENT",
      isRostered: true,
      shiftName: "Morning",
      workDate: "2026-08-17",
    });
    expect(monday.counts.present).toBe(0);
    expect(monday.counts.absent).toBe(1);

    const tuesday = await getAttendanceBoard(prisma, {
      workDate: "2026-08-18",
      now,
    });
    expect(tuesday.rows).toEqual([]);

    const wednesday = await getAttendanceBoard(prisma, {
      workDate: "2026-08-19",
      now,
    });
    expect(wednesday.rows.find((row) => row.userId === executive.id)).toMatchObject({
      status: "LEAVE",
      suggestedStatus: "LEAVE",
      hasApprovedLeave: true,
    });

    const balances = await listLeaveBalances(prisma, { now });
    expect(balances.fiscalYearLabel).toBe("FY 2026–27");
    expect(balances.rows.find((row) => row.userId === executive.id)).toMatchObject({
      designation: "Executive",
    });
    expect(
      balances.rows
        .find((row) => row.userId === executive.id)
        ?.buckets.find((bucket) => bucket.type === "SICK"),
    ).toMatchObject({ used: 1, remaining: 4, entitlement: 5 });
  });

  it("lets an Admin create a company holiday and treats that date as non-working", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });

    await expect(
      createCompanyHoliday(prisma, {
        actorId: executive.id,
        date: "2026-08-20",
        name: "Office closed",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.NOT_ADMIN);

    await expect(
      createCompanyHoliday(prisma, {
        actorId: admin.id,
        date: "2026-12-16",
        name: "Victory extra",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.PUBLIC_HOLIDAY);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    await expect(
      createCompanyHoliday(prisma, {
        actorId: admin.id,
        date: "2026-08-17",
        name: "Clash",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.ROSTERED);

    const created = await createCompanyHoliday(prisma, {
      actorId: admin.id,
      date: "2026-08-20",
      name: "  Foundation Day  ",
    });
    expect(created).toMatchObject({
      date: "2026-08-20",
      name: "Foundation Day",
      kind: "CH",
    });

    await expect(
      createCompanyHoliday(prisma, {
        actorId: admin.id,
        date: "2026-08-20",
        name: "Again",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.DUPLICATE_DATE);

    await expect(
      assignRosterSlot(prisma, {
        actorId: admin.id,
        weekId: week.id,
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-20",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.COMPANY_HOLIDAY);

    const leave = await createLeaveRequest(prisma, {
      actorId: executive.id,
      leaveType: "CASUAL",
      startDate: "2026-08-19",
      endDate: "2026-08-20",
      reason: "Trip",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: leave.id,
      decision: "APPROVED",
    });

    const balances = await listLeaveBalances(prisma, { now });
    expect(balances.holidays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2026-08-20", kind: "CH" }),
        expect.objectContaining({ date: "2026-12-16", kind: "PH" }),
      ]),
    );
    expect(
      balances.rows
        .find((row) => row.userId === executive.id)
        ?.buckets.find((bucket) => bucket.type === "CASUAL"),
    ).toMatchObject({ used: 1, remaining: 4, entitlement: 5 });

    const holidayBoard = await getAttendanceBoard(prisma, {
      workDate: "2026-08-20",
      now,
    });
    expect(holidayBoard.companyHolidayName).toBe("Foundation Day");
    expect(holidayBoard.rows).toEqual([]);
    expect(holidayBoard.counts.leave).toBe(0);
  });

  it("lets an Admin raise or lower per-person leave limits from the default of 5", async () => {
    const { admin, executive } = await seedPeople(prisma);

    await expect(
      updateLeaveLimits(prisma, {
        actorId: executive.id,
        userId: executive.id,
        limits: { CASUAL: 8, SICK: 5, UNPAID: 5, EARLY: 5 },
      }),
    ).rejects.toThrow(LEAVE_ERRORS.NOT_ADMIN);

    await updateLeaveLimits(prisma, {
      actorId: admin.id,
      userId: executive.id,
      limits: { CASUAL: 8, SICK: 3, UNPAID: 0, EARLY: 5 },
    });

    const balances = await listLeaveBalances(prisma, { now });
    const row = balances.rows.find((item) => item.userId === executive.id);
    expect(row?.buckets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "CASUAL", entitlement: 8, remaining: 8 }),
        expect.objectContaining({ type: "SICK", entitlement: 3, remaining: 3 }),
        expect.objectContaining({ type: "UNPAID", entitlement: 0, remaining: 0 }),
        expect.objectContaining({ type: "EARLY", entitlement: 5, remaining: 5 }),
      ]),
    );
  });

  it("shows an executive only their own leave balance plus the holiday year grid", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const other = await prisma.user.create({
      data: {
        employeeId: "1511",
        name: "Other Executive",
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

    const adminBoard = await listLeaveBalances(prisma, {
      now,
      viewerId: admin.id,
    });
    expect(adminBoard.rows.map((row) => row.userId).sort()).toEqual(
      [executive.id, other.id].sort(),
    );
    expect(adminBoard.holidays.length).toBeGreaterThan(0);

    const mine = await listLeaveBalances(prisma, {
      now,
      viewerId: executive.id,
    });
    expect(mine.rows.map((row) => row.userId)).toEqual([executive.id]);
    expect(mine.holidays).toEqual(adminBoard.holidays);
    expect(mine.fiscalYearLabel).toBe(adminBoard.fiscalYearLabel);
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
