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
  deleteCompanyHoliday,
  listLeaveBalances,
  reviewLeaveRequest,
  updateLeaveLimits,
} from "../../lib/leave/server/leave-service";
import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";
import {
  assignRosterSlot as assignRosterSlotAt,
  createNextWeekDraft,
  createShift,
  importNextWeekRoster,
  loadRosterBoard,
  publishRosterWeek,
  removeShift,
  setWeeklyHolidayEnabled,
  startCurrentWeek,
} from "../../lib/roster/server/roster-service";

const now = new Date("2026-08-17T06:00:00.000Z");
const tempPassword = "TempPassw0rd12";

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now });
}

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

  it("tags next week against this week and copies live this week only on New shift", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    const empty = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(empty.nextWeek?.status).toBe("DRAFT");
    expect(empty.nextWeekRelation).toBe("same_as_current");

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    const diverged = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(diverged.nextWeek?.slots).toEqual([]);
    expect(diverged.nextWeekRelation).toBe("modified");

    await createNextWeekDraft(prisma, { actorId: admin.id, now });
    const copied = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(copied.nextWeekRelation).toBe("same_as_current");
    expect(copied.nextWeek?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-24",
      }),
    ]);
  });

  it("bootstraps the standing plan from this week when next week is still a draft on Monday", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });

    const rolled = await loadRosterBoard(prisma, {
      now: new Date("2026-08-24T06:00:00.000Z"),
      includeDrafts: true,
    });
    expect(rolled.week?.status).toBe("PUBLISHED");
    expect(rolled.week?.weekStart).toBe("2026-08-24");
    expect(rolled.week?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-24",
      }),
    ]);
    expect(rolled.nextWeek?.weekStart).toBe("2026-08-31");
    expect(rolled.nextWeek?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-31",
      }),
    ]);
    expect(rolled.nextWeekRelation).toBe("same_as_current");
  });

  it("does not carry this-week edits forward and discards unpublished next-week edits at rollover", async () => {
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
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-17",
    });
    const draft = await createNextWeekDraft(prisma, { actorId: admin.id, now });
    await publishRosterWeek(prisma, { actorId: admin.id, weekId: draft.id });

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-18",
    });
    const afterThisWeekEdit = await loadRosterBoard(prisma, {
      now,
      includeDrafts: true,
    });
    expect(afterThisWeekEdit.nextWeekRelation).toBe("modified");
    expect(
      afterThisWeekEdit.nextWeek?.slots.some((slot) => slot.workDate === "2026-08-25"),
    ).toBe(false);

    const nextMonday = new Date("2026-08-24T06:00:00.000Z");
    const rolled = await loadRosterBoard(prisma, {
      now: nextMonday,
      includeDrafts: true,
    });
    expect(rolled.week?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-24",
      }),
    ]);
    expect(rolled.nextWeek?.weekStart).toBe("2026-08-31");

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: rolled.week!.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-25",
    });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: rolled.nextWeek!.id,
      userId: other.id,
      shiftId: "shift-evening",
      workDate: "2026-08-31",
    });

    const following = await loadRosterBoard(prisma, {
      now: new Date("2026-08-31T06:00:00.000Z"),
      includeDrafts: true,
    });
    expect(following.week?.weekStart).toBe("2026-08-31");
    expect(following.week?.slots).toEqual([
      expect.objectContaining({
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-31",
      }),
    ]);
    expect(
      following.week?.slots.some((slot) => slot.userId === other.id),
    ).toBe(false);
    expect(
      following.week?.slots.some((slot) => slot.workDate === "2026-09-01"),
    ).toBe(false);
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
      "Split",
      "Evening",
      "Night",
    ]);
    expect(board.shifts.map((shift) => shift.sortOrder)).toEqual([1, 2, 3, 4]);

    await expect(
      createShift(prisma, {
        actorId: admin.id,
        name: "Morning",
        startTime: "08:00",
        endTime: "12:00",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.DUPLICATE_SHIFT);
  });

  it("imports a next-week draft from a weekly CSV and replaces it on a second upload", async () => {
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
    await startCurrentWeek(prisma, { actorId: admin.id, now });
    const leave = await createLeaveRequest(prisma, {
      actorId: executive.id,
      leaveType: "CASUAL",
      startDate: "2026-08-25",
      endDate: "2026-08-25",
      reason: "Family visit",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: leave.id,
      decision: "APPROVED",
    });
    await createCompanyHoliday(prisma, {
      actorId: admin.id,
      date: "2026-08-26",
      name: "Office closed",
    });

    const csv = `Week 31
Morning/Shift - A  (7:00 AM - 3:00 PM),,Evening/Shift - B  (03:00 PM - 11:00 PM),,Night/Shift - C  (11:00 PM - 07:00 AM)
Name,ID No,Name,ID No,Name
CS Executive,1510,Ghost,9999,Nobody
`;
    const report = await importNextWeekRoster(prisma, {
      actorId: admin.id,
      csv,
      now,
    });
    expect(report.placedCount).toBe(1);
    expect(report.unmatched.map((row) => row.reason).sort()).toEqual([
      "unknown_person",
      "unknown_person",
    ]);
    expect(report.leavePlacements).toEqual([
      expect.objectContaining({
        employeeId: "1510",
        dates: ["2026-08-25"],
      }),
    ]);

    const board = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(board.nextWeek?.status).toBe("DRAFT");
    const workDates = [
      ...new Set(board.nextWeek?.slots.map((slot) => slot.workDate)),
    ].sort();
    expect(workDates).toEqual([
      "2026-08-24",
      "2026-08-25",
      "2026-08-27",
      "2026-08-28",
      "2026-08-29",
    ]);
    expect(board.companyHolidayDates).toContain("2026-08-26");
    expect(board.companyHolidayDates).toContain("2026-08-30");
    expect(board.companyHolidayDates).not.toContain("2026-08-28");
    expect(
      board.nextWeek?.slots.every((slot) => slot.shiftId === "shift-morning"),
    ).toBe(true);
    expect(board.approvedLeaveKeys).toContain(`${executive.id}:2026-08-25`);

    const eveningCsv = `Week 31
Morning (7:00 AM - 3:00 PM),,Evening (3:00 PM - 11:00 PM)
Name,ID No,Name,ID No
Someone,0000,Other Executive,1511
`;
    await importNextWeekRoster(prisma, {
      actorId: admin.id,
      csv: eveningCsv,
      now,
    });
    const replaced = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(replaced.nextWeek?.slots.map((slot) => slot.userId)).toEqual(
      expect.arrayContaining([other.id]),
    );
    expect(
      replaced.nextWeek?.slots.some((slot) => slot.userId === executive.id),
    ).toBe(false);
    expect(
      replaced.nextWeek?.slots.every((slot) => slot.shiftId === "shift-evening"),
    ).toBe(true);

    await publishRosterWeek(prisma, {
      actorId: admin.id,
      weekId: replaced.nextWeek!.id,
    });
    await expect(
      importNextWeekRoster(prisma, { actorId: admin.id, csv, now }),
    ).rejects.toThrow(ROSTER_ERRORS.CSV_NEXT_WEEK_PUBLISHED);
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
    const pastSlot = await prisma.rosterSlot.create({
      data: {
        rosterWeekId: week.id,
        userId: executive.id,
        shiftId: split.id,
        workDate: new Date("2026-08-16T00:00:00.000Z"),
      },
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

    await removeShift(prisma, { actorId: admin.id, shiftId: split.id, now });

    const board = await loadRosterBoard(prisma, {
      now,
      includeDrafts: true,
    });
    expect(board.shifts.map((shift) => shift.name)).toEqual([
      "Morning",
      "Evening",
      "Night",
    ]);
    expect(
      board.week?.slots.filter((slot) => slot.workDate === "2026-08-17"),
    ).toEqual([]);
    await expect(
      prisma.rosterSlot.findUnique({ where: { id: pastSlot.id } }),
    ).resolves.not.toBeNull();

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

  it("lets an Admin remove a company holiday so that date is a working day again", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });

    await createCompanyHoliday(prisma, {
      actorId: admin.id,
      date: "2026-08-21",
      name: "Office closed",
    });

    await expect(
      deleteCompanyHoliday(prisma, {
        actorId: executive.id,
        date: "2026-08-21",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.NOT_ADMIN);

    await expect(
      deleteCompanyHoliday(prisma, {
        actorId: admin.id,
        date: "2026-08-19",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.NOT_FOUND);

    const removed = await deleteCompanyHoliday(prisma, {
      actorId: admin.id,
      date: "2026-08-21",
    });
    expect(removed).toMatchObject({
      date: "2026-08-21",
      name: "Office closed",
      kind: "CH",
    });

    const balances = await listLeaveBalances(prisma, { now });
    expect(balances.holidays).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2026-08-21", kind: "CH" }),
      ]),
    );

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-21",
    });

    const openBoard = await getAttendanceBoard(prisma, {
      workDate: "2026-08-21",
      now,
    });
    expect(openBoard.companyHolidayName).toBeNull();
    expect(openBoard.rows.map((row) => row.userId)).toEqual([executive.id]);
  });

  it("treats Sunday as the weekly holiday across roster, leave, and attendance", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });

    await expect(
      createCompanyHoliday(prisma, {
        actorId: admin.id,
        date: "2026-08-23",
        name: "Sunday extra",
      }),
    ).rejects.toThrow(HOLIDAY_ERRORS.WEEKLY_HOLIDAY);

    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-21",
    });
    await expect(
      assignRosterSlot(prisma, {
        actorId: admin.id,
        weekId: week.id,
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-23",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.WEEKLY_HOLIDAY);

    const board = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(board.companyHolidayDates).toContain("2026-08-23");
    expect(board.companyHolidayDates).not.toContain("2026-08-21");

    const leave = await createLeaveRequest(prisma, {
      actorId: executive.id,
      leaveType: "CASUAL",
      startDate: "2026-08-21",
      endDate: "2026-08-23",
      reason: "Weekend trip",
    });
    await reviewLeaveRequest(prisma, {
      actorId: admin.id,
      requestId: leave.id,
      decision: "APPROVED",
    });

    const balances = await listLeaveBalances(prisma, { now });
    expect(balances.holidays.some((holiday) => holiday.kind === "WH")).toBe(false);
    expect(
      balances.rows
        .find((row) => row.userId === executive.id)
        ?.buckets.find((bucket) => bucket.type === "CASUAL"),
    ).toMatchObject({ used: 2, remaining: 3, entitlement: 5 });

    const sundayBoard = await getAttendanceBoard(prisma, {
      workDate: "2026-08-23",
      now,
    });
    expect(sundayBoard.companyHolidayName).toBeNull();
    expect(sundayBoard.weeklyHolidayName).toBe("Sunday");
    expect(sundayBoard.rows).toEqual([]);
  });

  it("lets an Admin disable Sunday holiday to assign work, then restore it and unassign", async () => {
    const { admin, executive } = await seedPeople(prisma);
    const week = await startCurrentWeek(prisma, { actorId: admin.id, now });

    await expect(
      setWeeklyHolidayEnabled(prisma, {
        actorId: executive.id,
        date: "2026-08-23",
        enabled: false,
        now,
      }),
    ).rejects.toThrow(ROSTER_ERRORS.NOT_ADMIN);
    await expect(
      setWeeklyHolidayEnabled(prisma, {
        actorId: admin.id,
        date: "2026-08-21",
        enabled: false,
        now,
      }),
    ).rejects.toThrow(ROSTER_ERRORS.WEEKLY_HOLIDAY_NOT_SUNDAY);

    await setWeeklyHolidayEnabled(prisma, {
      actorId: admin.id,
      date: "2026-08-23",
      enabled: false,
      now,
    });
    await assignRosterSlot(prisma, {
      actorId: admin.id,
      weekId: week.id,
      userId: executive.id,
      shiftId: "shift-morning",
      workDate: "2026-08-23",
    });

    const workingBoard = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(workingBoard.companyHolidayDates).not.toContain("2026-08-23");
    expect(workingBoard.weeklyHolidayWorkingDates).toContain("2026-08-23");
    expect(
      workingBoard.week?.slots.some((slot) => slot.workDate === "2026-08-23"),
    ).toBe(true);

    const workingAttendance = await getAttendanceBoard(prisma, {
      workDate: "2026-08-23",
      now,
    });
    expect(workingAttendance.weeklyHolidayName).toBeNull();
    expect(workingAttendance.rows).toHaveLength(1);

    await setWeeklyHolidayEnabled(prisma, {
      actorId: admin.id,
      date: "2026-08-23",
      enabled: true,
      now,
    });

    const holidayBoard = await loadRosterBoard(prisma, { now, includeDrafts: true });
    expect(holidayBoard.companyHolidayDates).toContain("2026-08-23");
    expect(holidayBoard.weeklyHolidayWorkingDates).not.toContain("2026-08-23");
    expect(
      holidayBoard.week?.slots.some((slot) => slot.workDate === "2026-08-23"),
    ).toBe(false);
    await expect(
      assignRosterSlot(prisma, {
        actorId: admin.id,
        weekId: week.id,
        userId: executive.id,
        shiftId: "shift-morning",
        workDate: "2026-08-23",
      }),
    ).rejects.toThrow(ROSTER_ERRORS.WEEKLY_HOLIDAY);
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
