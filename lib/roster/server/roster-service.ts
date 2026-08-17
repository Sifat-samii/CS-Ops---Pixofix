import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  eachDayOfWeek,
  isDateInRange,
  nextWeekBounds,
  parseDateKey,
  weekBoundsContaining,
  type WeekBounds,
} from "../../hr/calendar";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { BASE_SHIFTS, isBaseShiftId } from "../domain/base-shifts";
import { isShiftEligibleRole } from "../domain/eligibility";
import { ROSTER_ERRORS } from "../domain/errors";
import { assertShiftOrder, parseShiftClock } from "../domain/shift-clock";
import {
  sumOvertimeMinutesByPersonDay,
  overtimePersonShiftKey,
  type OvertimePersonDayHours,
} from "../../overtime/domain/hours";

type Db = PrismaClient | Prisma.TransactionClient;

const weekInclude = {
  slots: {
    include: {
      user: {
        select: { id: true, name: true, employeeId: true, role: true },
      },
      shift: true,
    },
  },
} satisfies Prisma.RosterWeekInclude;

export type RosterPerson = {
  id: string;
  name: string;
  employeeId: string;
  role: "ADMIN" | "CS_EXECUTIVE";
};

export type RosterShiftRecord = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
  active: boolean;
};

export type RosterSlotRecord = {
  id: string;
  userId: string;
  shiftId: string;
  shiftName: string;
  workDate: string;
  user: RosterPerson;
};

export type RosterWeekRecord = {
  id: string;
  weekStart: string;
  weekEnd: string;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: Date | null;
  slots: RosterSlotRecord[];
};

export type RosterBoard = {
  today: string;
  bounds: WeekBounds;
  week: RosterWeekRecord | null;
  nextWeek: RosterWeekRecord | null;
  shifts: RosterShiftRecord[];
  people: RosterPerson[];
  approvedLeaveKeys: string[];
  approvedOvertime: OvertimePersonDayHours[];
  companyHolidayDates: string[];
};

function isUniqueViolation(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if (
    "code" in error &&
    error.code === "P2002" &&
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "target" in error.meta
  ) {
    const target = error.meta.target;
    if (Array.isArray(target) && target.includes(field)) {
      return true;
    }
  }
  const message = error instanceof Error ? error.message : "";
  return (
    message.includes("Unique constraint failed") &&
    message.includes(`\`${field}\``)
  );
}

function toShift(shift: {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
  active: boolean;
}): RosterShiftRecord {
  return shift;
}

function toWeek(week: Prisma.RosterWeekGetPayload<{ include: typeof weekInclude }>): RosterWeekRecord {
  return {
    id: week.id,
    weekStart: dateKey(week.weekStart),
    weekEnd: dateKey(week.weekEnd),
    status: week.status,
    publishedAt: week.publishedAt,
    slots: week.slots.map((slot) => ({
      id: slot.id,
      userId: slot.userId,
      shiftId: slot.shiftId,
      shiftName: slot.shift.name,
      workDate: dateKey(slot.workDate),
      user: slot.user,
    })),
  };
}

export function leaveAssignmentKey(userId: string, workDate: string): string {
  return `${userId}:${workDate}`;
}

export async function ensureDefaultShifts(db: Db): Promise<void> {
  for (const shift of BASE_SHIFTS) {
    await db.shift.upsert({
      where: { id: shift.id },
      create: { ...shift, active: true },
      update: {
        name: shift.name,
        startTime: shift.startTime,
        endTime: shift.endTime,
        sortOrder: shift.sortOrder,
        active: true,
      },
    });
  }
  await db.rosterSlot.deleteMany({
    where: { user: { role: { not: "CS_EXECUTIVE" } } },
  });
}

export async function listShifts(db: Db): Promise<RosterShiftRecord[]> {
  await ensureDefaultShifts(db);
  const shifts = await db.shift.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return shifts.map(toShift);
}

export async function createShift(
  db: Db,
  input: { actorId: string; name: string; startTime: string; endTime: string },
): Promise<RosterShiftRecord> {
  const name = input.name.trim();
  if (name === "") {
    throw new Error(ROSTER_ERRORS.INVALID_SHIFT_NAME);
  }
  const startTime = parseShiftClock(input.startTime);
  const endTime = parseShiftClock(input.endTime);
  assertShiftOrder(startTime, endTime);
  const maxSort = await db.shift.aggregate({ _max: { sortOrder: true } });
  try {
    const shift = await db.shift.create({
      data: {
        name,
        startTime,
        endTime,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    });
    await db.auditLog.create({
      data: {
        actorId: input.actorId,
        targetId: input.actorId,
        action: "ROSTER_SHIFT_CREATED",
        details: { name, startTime, endTime },
      },
    });
    return toShift(shift);
  } catch (error) {
    if (isUniqueViolation(error, "name")) {
      throw new Error(ROSTER_ERRORS.DUPLICATE_SHIFT);
    }
    throw error;
  }
}

export async function removeShift(
  db: Db,
  input: { actorId: string; shiftId: string },
): Promise<void> {
  await ensureDefaultShifts(db);
  const shift = await db.shift.findFirst({
    where: { id: input.shiftId, active: true },
  });
  if (!shift) {
    throw new Error(ROSTER_ERRORS.SHIFT_NOT_FOUND);
  }
  if (isBaseShiftId(shift.id)) {
    throw new Error(ROSTER_ERRORS.BASE_SHIFT_LOCKED);
  }
  await db.rosterSlot.deleteMany({ where: { shiftId: shift.id } });
  await db.shift.delete({ where: { id: shift.id } });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "ROSTER_SHIFT_REMOVED",
      details: {
        shiftId: shift.id,
        name: shift.name,
        startTime: shift.startTime,
        endTime: shift.endTime,
      },
    },
  });
}

export async function listRosterablePeople(db: Db): Promise<RosterPerson[]> {
  return db.user.findMany({
    where: { accountStatus: "ACTIVE", role: "CS_EXECUTIVE" },
    select: { id: true, name: true, employeeId: true, role: true },
    orderBy: [{ name: "asc" }, { employeeId: "asc" }],
  });
}

async function findWeekByStart(
  db: Db,
  weekStart: Date,
): Promise<RosterWeekRecord | null> {
  const week = await db.rosterWeek.findUnique({
    where: { weekStart },
    include: weekInclude,
  });
  return week ? toWeek(week) : null;
}

export async function listApprovedLeaveKeys(
  db: Db,
  peopleIds: string[],
  start: Date,
  end: Date,
): Promise<string[]> {
  if (peopleIds.length === 0) {
    return [];
  }
  const requests = await db.leaveRequest.findMany({
    where: {
      userId: { in: peopleIds },
      status: "APPROVED",
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { userId: true, startDate: true, endDate: true },
  });
  const keys: string[] = [];
  for (const request of requests) {
    for (
      let cursor = request.startDate;
      cursor.getTime() <= request.endDate.getTime();
      cursor = addUtcDays(cursor, 1)
    ) {
      if (cursor.getTime() >= start.getTime() && cursor.getTime() <= end.getTime()) {
        keys.push(leaveAssignmentKey(request.userId, dateKey(cursor)));
      }
    }
  }
  return keys;
}

async function listApprovedOvertime(
  db: Db,
  peopleIds: string[],
  start: Date,
  end: Date,
): Promise<OvertimePersonDayHours[]> {
  if (peopleIds.length === 0) {
    return [];
  }
  const [rows, slots] = await Promise.all([
    db.overtimeEntry.findMany({
      where: {
        userId: { in: peopleIds },
        status: { in: ["APPROVED", "PENDING"] },
        workDate: { gte: start, lte: end },
        shiftId: { not: null },
      },
      select: { userId: true, workDate: true, extraMinutes: true, shiftId: true },
    }),
    db.rosterSlot.findMany({
      where: {
        userId: { in: peopleIds },
        workDate: { gte: start, lte: end },
      },
      select: { userId: true, workDate: true, shiftId: true },
    }),
  ]);
  const liveShiftKeys = new Set(
    slots.map((slot) =>
      overtimePersonShiftKey(slot.userId, dateKey(slot.workDate), slot.shiftId),
    ),
  );
  return sumOvertimeMinutesByPersonDay(
    rows.flatMap((row) => {
      if (!row.shiftId) {
        return [];
      }
      const mapped = {
        userId: row.userId,
        workDate: dateKey(row.workDate),
        shiftId: row.shiftId,
        extraMinutes: row.extraMinutes,
      };
      return liveShiftKeys.has(
        overtimePersonShiftKey(mapped.userId, mapped.workDate, mapped.shiftId),
      )
        ? [mapped]
        : [];
    }),
  );
}

export async function loadRosterBoard(
  db: Db,
  input: { now?: Date; includeDrafts: boolean },
): Promise<RosterBoard> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const bounds = weekBoundsContaining(today);
  const nextBounds = nextWeekBounds(bounds);
  const [shifts, people, currentWeek, nextWeek] = await Promise.all([
    listShifts(db),
    listRosterablePeople(db),
    findWeekByStart(db, bounds.weekStart),
    findWeekByStart(db, nextBounds.weekStart),
  ]);
  const visibleCurrent =
    currentWeek && (input.includeDrafts || currentWeek.status === "PUBLISHED")
      ? currentWeek
      : null;
  const visibleNext =
    nextWeek && (input.includeDrafts || nextWeek.status === "PUBLISHED")
      ? nextWeek
      : null;
  const rangeEnd = visibleNext
    ? parseDateKey(visibleNext.weekEnd)
    : bounds.weekEnd;
  const approvedLeaveKeys = await listApprovedLeaveKeys(
    db,
    people.map((person) => person.id),
    bounds.weekStart,
    rangeEnd,
  );
  const [companyHolidays, approvedOvertime] = await Promise.all([
    db.companyHoliday.findMany({
      where: { date: { gte: bounds.weekStart, lte: rangeEnd } },
      select: { date: true },
    }),
    listApprovedOvertime(
      db,
      people.map((person) => person.id),
      bounds.weekStart,
      rangeEnd,
    ),
  ]);
  return {
    today: dateKey(today),
    bounds,
    week: visibleCurrent,
    nextWeek: visibleNext,
    shifts,
    people,
    approvedLeaveKeys,
    approvedOvertime,
    companyHolidayDates: companyHolidays.map((holiday) => dateKey(holiday.date)),
  };
}

export async function startCurrentWeek(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<RosterWeekRecord> {
  await ensureDefaultShifts(db);
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const bounds = weekBoundsContaining(today);
  const existing = await findWeekByStart(db, bounds.weekStart);
  if (existing) {
    return existing;
  }
  const week = await db.rosterWeek.create({
    data: {
      weekStart: bounds.weekStart,
      weekEnd: bounds.weekEnd,
      status: "PUBLISHED",
      createdById: input.actorId,
      publishedAt: new Date(),
    },
    include: weekInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "ROSTER_WEEK_STARTED",
      details: { weekStart: dateKey(bounds.weekStart) },
    },
  });
  return toWeek(week);
}

export async function createNextWeekDraft(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<RosterWeekRecord> {
  await ensureDefaultShifts(db);
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const currentBounds = weekBoundsContaining(today);
  const nextBounds = nextWeekBounds(currentBounds);
  const existing = await findWeekByStart(db, nextBounds.weekStart);
  if (existing) {
    return existing;
  }
  const current = await db.rosterWeek.findUnique({
    where: { weekStart: currentBounds.weekStart },
    include: { slots: true },
  });
  const week = await db.rosterWeek.create({
    data: {
      weekStart: nextBounds.weekStart,
      weekEnd: nextBounds.weekEnd,
      status: "DRAFT",
      createdById: input.actorId,
      slots: current
        ? {
            create: current.slots.map((slot) => ({
              userId: slot.userId,
              shiftId: slot.shiftId,
              workDate: addUtcDays(slot.workDate, 7),
            })),
          }
        : undefined,
    },
    include: weekInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "ROSTER_NEXT_WEEK_DRAFTED",
      details: { weekStart: dateKey(nextBounds.weekStart) },
    },
  });
  return toWeek(week);
}

export async function publishRosterWeek(
  db: Db,
  input: { actorId: string; weekId: string },
): Promise<RosterWeekRecord> {
  const week = await db.rosterWeek.findUnique({
    where: { id: input.weekId },
    include: weekInclude,
  });
  if (!week) {
    throw new Error(ROSTER_ERRORS.NOT_FOUND);
  }
  if (week.status !== "DRAFT") {
    throw new Error(ROSTER_ERRORS.NOT_DRAFT);
  }
  const published = await db.rosterWeek.update({
    where: { id: week.id },
    data: { status: "PUBLISHED", publishedAt: new Date() },
    include: weekInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "ROSTER_WEEK_PUBLISHED",
      details: { weekStart: dateKey(week.weekStart) },
    },
  });
  return toWeek(published);
}

async function requireEditableWeek(db: Db, weekId: string, now = new Date()) {
  const week = await db.rosterWeek.findUnique({ where: { id: weekId } });
  if (!week) {
    throw new Error(ROSTER_ERRORS.NOT_FOUND);
  }
  const today = calendarDateInTimeZone(now);
  if (week.weekEnd.getTime() < today.getTime()) {
    throw new Error(ROSTER_ERRORS.READ_ONLY);
  }
  return week;
}

export async function assignRosterSlot(
  db: Db,
  input: {
    actorId: string;
    weekId: string;
    userId: string;
    shiftId: string;
    workDate: string;
    acknowledgeLeaveConflict?: boolean;
  },
): Promise<void> {
  await ensureDefaultShifts(db);
  const week = await requireEditableWeek(db, input.weekId);
  const workDate = parseDateKey(input.workDate);
  if (!isDateInRange(workDate, week.weekStart, week.weekEnd)) {
    throw new Error(ROSTER_ERRORS.DATE_OUTSIDE_WEEK);
  }
  const companyHoliday = await db.companyHoliday.findUnique({
    where: { date: workDate },
    select: { id: true },
  });
  if (companyHoliday) {
    throw new Error(ROSTER_ERRORS.COMPANY_HOLIDAY);
  }
  const [person, shift] = await Promise.all([
    db.user.findFirst({
      where: { id: input.userId, accountStatus: "ACTIVE" },
      select: { id: true, role: true },
    }),
    db.shift.findFirst({ where: { id: input.shiftId, active: true } }),
  ]);
  if (!person) {
    throw new Error(ROSTER_ERRORS.PERSON_NOT_FOUND);
  }
  if (!isShiftEligibleRole(person.role)) {
    throw new Error(ROSTER_ERRORS.ADMIN_NOT_ROSTERABLE);
  }
  if (!shift) {
    throw new Error(ROSTER_ERRORS.SHIFT_NOT_FOUND);
  }
  const approvedLeave = await db.leaveRequest.findFirst({
    where: {
      userId: person.id,
      status: "APPROVED",
      startDate: { lte: workDate },
      endDate: { gte: workDate },
    },
    select: { id: true },
  });
  if (approvedLeave && !input.acknowledgeLeaveConflict) {
    throw new Error(ROSTER_ERRORS.LEAVE_CONFLICT);
  }
  await db.rosterSlot.upsert({
    where: {
      rosterWeekId_userId_workDate: {
        rosterWeekId: week.id,
        userId: person.id,
        workDate,
      },
    },
    update: { shiftId: shift.id },
    create: {
      rosterWeekId: week.id,
      userId: person.id,
      shiftId: shift.id,
      workDate,
    },
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: person.id,
      action: "ROSTER_SLOT_ASSIGNED",
      details: {
        weekId: week.id,
        shiftId: shift.id,
        workDate: dateKey(workDate),
      },
    },
  });
}

export async function unassignRosterSlot(
  db: Db,
  input: { actorId: string; weekId: string; userId: string; workDate: string },
): Promise<void> {
  const week = await requireEditableWeek(db, input.weekId);
  const workDate = parseDateKey(input.workDate);
  const deleted = await db.rosterSlot.deleteMany({
    where: {
      rosterWeekId: week.id,
      userId: input.userId,
      workDate,
    },
  });
  if (deleted.count === 0) {
    return;
  }
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.userId,
      action: "ROSTER_SLOT_UNASSIGNED",
      details: { weekId: week.id, workDate: dateKey(workDate) },
    },
  });
}

export async function listRosterHistory(
  db: Db,
  input: { now?: Date } = {},
): Promise<RosterWeekRecord[]> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const weeks = await db.rosterWeek.findMany({
    where: {
      status: "PUBLISHED",
      weekEnd: { lt: today },
    },
    include: weekInclude,
    orderBy: { weekStart: "desc" },
  });
  return weeks.map(toWeek);
}

export async function getRosterWeek(
  db: Db,
  weekId: string,
): Promise<RosterWeekRecord> {
  const week = await db.rosterWeek.findUnique({
    where: { id: weekId },
    include: weekInclude,
  });
  if (!week) {
    throw new Error(ROSTER_ERRORS.NOT_FOUND);
  }
  return toWeek(week);
}

export function weekDayKeys(weekStart: string): string[] {
  return eachDayOfWeek(parseDateKey(weekStart)).map(dateKey);
}
