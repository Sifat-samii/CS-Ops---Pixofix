import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  eachDayOfWeek,
  isDateInRange,
  isWeeklyHolidayWeekday,
  isoWeekFromDate,
  nextWeekBounds,
  parseDateKey,
  storedDateKey,
  weekBoundsContaining,
  type WeekBounds,
} from "../../hr/calendar";
import {
  loadWorkingCalendar,
  type WorkingCalendar,
} from "../../hr/working-calendar";
import {
  compareWeekAssignments,
  patternFromSlots,
  workDateForWeekday,
  type NextWeekRelation,
  type StandingPatternSlot,
} from "../domain/standing-plan";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { isUniqueConstraintViolation } from "../../prisma-errors";
import { BASE_SHIFTS, isBaseShiftId } from "../domain/base-shifts";
import { isShiftEligibleRole } from "../domain/eligibility";
import { ROSTER_ERRORS } from "../domain/errors";
import {
  matchRosterCsv,
  parseRosterImportRows,
  ROSTER_WEEKDAY_KEYS,
  type RosterCsvPlacement,
  type RosterCsvUnmatched,
  type RosterWeekdayKey,
} from "../domain/roster-csv";
import {
  readRosterSpreadsheetRows,
  type RosterImportFile,
} from "../domain/roster-spreadsheet";
import {
  assertShiftOrder,
  parseShiftClock,
  sortShiftsByStartTime,
} from "../domain/shift-clock";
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
  shiftStartTime: string;
  shiftEndTime: string;
  workDate: string;
  user: RosterPerson;
};

export type RosterWeekRecord = {
  id: string;
  weekStart: string;
  weekEnd: string;
  isoWeekYear: number;
  isoWeek: number;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: Date | null;
  slots: RosterSlotRecord[];
};

export type RosterHistoryRecord = RosterWeekRecord & {
  approvedLeaveKeys: string[];
  approvedOvertime: OvertimePersonDayHours[];
  companyHolidays: Array<{ date: string; name: string }>;
  weeklyHolidayWorkingDates: string[];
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
  weeklyHolidayWorkingDates: string[];
  nextWeekRelation: NextWeekRelation | null;
};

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
  const iso = rosterWeekIsoFields(week.weekStart);
  return {
    id: week.id,
    weekStart: dateKey(week.weekStart),
    weekEnd: dateKey(week.weekEnd),
    isoWeekYear:
      typeof week.isoWeekYear === "number" ? week.isoWeekYear : iso.isoWeekYear,
    isoWeek: typeof week.isoWeek === "number" ? week.isoWeek : iso.isoWeek,
    status: week.status,
    publishedAt: week.publishedAt,
    slots: week.slots.map((slot) => ({
      id: slot.id,
      userId: slot.userId,
      shiftId: slot.shiftId,
      shiftName: slot.shift.name,
      shiftStartTime: slot.shift.startTime,
      shiftEndTime: slot.shift.endTime,
      workDate: dateKey(slot.workDate),
      user: slot.user,
    })),
  };
}

function rosterWeekIsoFields(weekStart: Date) {
  return isoWeekFromDate(weekStart);
}

export function leaveAssignmentKey(userId: string, workDate: string): string {
  return `${userId}:${workDate}`;
}

function slotWorkDate(date: Date): Date {
  return parseDateKey(storedDateKey(date));
}

async function resolveRosterActorId(
  db: Db,
  preferred?: string,
): Promise<string | null> {
  if (preferred) {
    return preferred;
  }
  const previous = await db.rosterWeek.findFirst({
    orderBy: { weekStart: "desc" },
    select: { createdById: true },
  });
  if (previous) {
    return previous.createdById;
  }
  const admin = await db.user.findFirst({
    where: { role: "ADMIN" },
    select: { id: true },
  });
  return admin?.id ?? null;
}

async function replaceWeekSlots(
  db: Db,
  weekId: string,
  slots: Array<{ userId: string; shiftId: string; workDate: Date }>,
): Promise<void> {
  await db.rosterSlot.deleteMany({ where: { rosterWeekId: weekId } });
  if (slots.length === 0) {
    return;
  }
  await db.rosterSlot.createMany({
    data: slots.map((slot) => ({
      rosterWeekId: weekId,
      userId: slot.userId,
      shiftId: slot.shiftId,
      workDate: slot.workDate,
    })),
  });
}

async function writeStandingPlan(
  db: Db,
  slots: StandingPatternSlot[],
): Promise<void> {
  await db.rosterPatternSlot.deleteMany();
  if (slots.length === 0) {
    return;
  }
  await db.rosterPatternSlot.createMany({
    data: slots.map((slot) => ({
      weekday: slot.weekday,
      userId: slot.userId,
      shiftId: slot.shiftId,
    })),
  });
}

function applyPatternToWeek(
  pattern: StandingPatternSlot[],
  weekStart: Date,
  weekEnd: Date,
  calendar: WorkingCalendar,
): Array<{ userId: string; shiftId: string; workDate: Date }> {
  return pattern.flatMap((row) => {
    const workDate = workDateForWeekday(weekStart, row.weekday);
    if (!isDateInRange(workDate, weekStart, weekEnd)) {
      return [];
    }
    if (calendar.isClosed(workDate)) {
      return [];
    }
    return [
      {
        userId: row.userId,
        shiftId: row.shiftId,
        workDate,
      },
    ];
  });
}

function shiftSlotsByDays(
  slots: Array<{ userId: string; shiftId: string; workDate: Date }>,
  days: number,
  weekStart: Date,
  weekEnd: Date,
  calendar: WorkingCalendar,
): Array<{ userId: string; shiftId: string; workDate: Date }> {
  return slots.flatMap((slot) => {
    const workDate = addUtcDays(slotWorkDate(slot.workDate), days);
    if (!isDateInRange(workDate, weekStart, weekEnd)) {
      return [];
    }
    if (calendar.isClosed(workDate)) {
      return [];
    }
    return [
      {
        userId: slot.userId,
        shiftId: slot.shiftId,
        workDate,
      },
    ];
  });
}

export async function ensureStandingRoster(
  db: Db,
  input: { now?: Date; actorId?: string } = {},
): Promise<void> {
  await ensureDefaultShifts(db);
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const bounds = weekBoundsContaining(today);
  const nextBounds = nextWeekBounds(bounds);
  const actorId = await resolveRosterActorId(db, input.actorId);
  if (!actorId) {
    return;
  }
  const previousStart = addUtcDays(bounds.weekStart, -7);
  const [current, next, patternRows, previous] = await Promise.all([
    db.rosterWeek.findUnique({
      where: { weekStart: bounds.weekStart },
      include: { slots: true },
    }),
    db.rosterWeek.findUnique({
      where: { weekStart: nextBounds.weekStart },
      select: { id: true },
    }),
    db.rosterPatternSlot.findMany({
      select: { weekday: true, userId: true, shiftId: true },
    }),
    db.rosterWeek.findUnique({
      where: { weekStart: previousStart },
      include: { slots: true },
    }),
  ]);
  const calendar = await loadWorkingCalendar(
    db,
    previous?.weekStart ?? bounds.weekStart,
    nextBounds.weekEnd,
  );
  let pattern: StandingPatternSlot[] = patternRows;
  let currentId = current?.id ?? null;

  if (current?.status === "DRAFT") {
    const sourceSlots =
      pattern.length > 0
        ? applyPatternToWeek(
            pattern,
            bounds.weekStart,
            bounds.weekEnd,
            calendar,
          )
        : previous
          ? shiftSlotsByDays(
              previous.slots,
              7,
              bounds.weekStart,
              bounds.weekEnd,
              calendar,
            )
          : [];
    if (pattern.length === 0) {
      pattern = patternFromSlots(sourceSlots);
      await writeStandingPlan(db, pattern);
    }
    await replaceWeekSlots(db, current.id, sourceSlots);
    await db.rosterWeek.update({
      where: { id: current.id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });
  } else if (!current && (pattern.length > 0 || previous?.status === "PUBLISHED")) {
    const sourceSlots =
      pattern.length > 0
        ? applyPatternToWeek(
            pattern,
            bounds.weekStart,
            bounds.weekEnd,
            calendar,
          )
        : shiftSlotsByDays(
            previous?.slots ?? [],
            7,
            bounds.weekStart,
            bounds.weekEnd,
            calendar,
          );
    if (pattern.length === 0) {
      pattern = patternFromSlots(sourceSlots);
      await writeStandingPlan(db, pattern);
    }
    try {
      const created = await db.rosterWeek.create({
        data: {
          weekStart: bounds.weekStart,
          weekEnd: bounds.weekEnd,
          ...rosterWeekIsoFields(bounds.weekStart),
          status: "PUBLISHED",
          createdById: actorId,
          publishedAt: new Date(),
          slots: {
            create: sourceSlots,
          },
        },
        select: { id: true },
      });
      currentId = created.id;
    } catch (error) {
      if (!isUniqueConstraintViolation(error, "weekStart")) {
        throw error;
      }
      const raced = await db.rosterWeek.findUnique({
        where: { weekStart: bounds.weekStart },
        select: { id: true },
      });
      currentId = raced?.id ?? null;
    }
  } else if (current) {
    currentId = current.id;
  }

  if (!currentId || next) {
    return;
  }

  const currentWeek = await db.rosterWeek.findUnique({
    where: { id: currentId },
    include: { slots: true },
  });
  if (!currentWeek) {
    return;
  }
  if (pattern.length === 0) {
    if (currentWeek.slots.length > 0) {
      pattern = patternFromSlots(currentWeek.slots);
      await writeStandingPlan(db, pattern);
    }
  } else {
    pattern = patternFromSlots(currentWeek.slots);
    await writeStandingPlan(db, pattern);
  }
  const nextSlots = applyPatternToWeek(
    pattern,
    nextBounds.weekStart,
    nextBounds.weekEnd,
    calendar,
  );
  try {
    await db.rosterWeek.create({
      data: {
        weekStart: nextBounds.weekStart,
        weekEnd: nextBounds.weekEnd,
        ...rosterWeekIsoFields(nextBounds.weekStart),
        status: "DRAFT",
        createdById: actorId,
        slots: {
          create: nextSlots,
        },
      },
    });
  } catch (error) {
    if (!isUniqueConstraintViolation(error, "weekStart")) {
      throw error;
    }
  }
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
  });
  return sortShiftsByStartTime(shifts.map(toShift));
}

async function reindexShiftSortOrders(db: Db): Promise<RosterShiftRecord[]> {
  const ordered = sortShiftsByStartTime(await db.shift.findMany());
  const next: RosterShiftRecord[] = [];
  for (const [index, shift] of ordered.entries()) {
    const sortOrder = index + 1;
    if (shift.sortOrder !== sortOrder) {
      await db.shift.update({
        where: { id: shift.id },
        data: { sortOrder },
      });
    }
    next.push(toShift({ ...shift, sortOrder }));
  }
  return next;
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
    const retired = await db.shift.findFirst({
      where: { name, active: false },
      select: { id: true },
    });
    const shift = retired
      ? await db.shift.update({
          where: { id: retired.id },
          data: { startTime, endTime, active: true },
        })
      : await db.shift.create({
          data: {
            name,
            startTime,
            endTime,
            sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
          },
        });
    const ordered = await reindexShiftSortOrders(db);
    await db.auditLog.create({
      data: {
        actorId: input.actorId,
        targetId: input.actorId,
        action: "ROSTER_SHIFT_CREATED",
        details: { name, startTime, endTime },
      },
    });
    return ordered.find((row) => row.id === shift.id) ?? toShift(shift);
  } catch (error) {
    if (isUniqueConstraintViolation(error, "name")) {
      throw new Error(ROSTER_ERRORS.DUPLICATE_SHIFT);
    }
    throw error;
  }
}

export async function removeShift(
  db: Db,
  input: { actorId: string; shiftId: string; now?: Date },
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
  const today = calendarDateInTimeZone(input.now ?? new Date());
  await db.rosterSlot.deleteMany({
    where: { shiftId: shift.id, workDate: { gte: today } },
  });
  await db.rosterPatternSlot.deleteMany({ where: { shiftId: shift.id } });
  await db.shift.update({ where: { id: shift.id }, data: { active: false } });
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
        extraMinutes: { gt: 0 },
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
  input: { now?: Date; includeDrafts: boolean; actorId?: string },
): Promise<RosterBoard> {
  await ensureStandingRoster(db, {
    now: input.now,
    actorId: input.actorId,
  });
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
  const [calendar, approvedOvertime] = await Promise.all([
    loadWorkingCalendar(db, bounds.weekStart, rangeEnd),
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
    weeklyHolidayWorkingDates: [...calendar.weeklyHolidayWorkingDates],
    companyHolidayDates: calendar.closedDateKeys(bounds.weekStart, rangeEnd),
    nextWeekRelation:
      visibleCurrent && visibleNext
        ? compareWeekAssignments(visibleCurrent.slots, visibleNext.slots)
        : null,
  };
}

export async function startCurrentWeek(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<RosterWeekRecord> {
  await ensureDefaultShifts(db);
  await ensureStandingRoster(db, input);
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
      ...rosterWeekIsoFields(bounds.weekStart),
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
  await ensureStandingRoster(db, input);
  const seeded = await findWeekByStart(db, bounds.weekStart);
  return seeded ?? toWeek(week);
}

export async function createNextWeekDraft(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<RosterWeekRecord> {
  await ensureDefaultShifts(db);
  await ensureStandingRoster(db, input);
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const currentBounds = weekBoundsContaining(today);
  const nextBounds = nextWeekBounds(currentBounds);
  const [current, calendar] = await Promise.all([
    db.rosterWeek.findUnique({
      where: { weekStart: currentBounds.weekStart },
      include: { slots: true },
    }),
    loadWorkingCalendar(db, nextBounds.weekStart, nextBounds.weekEnd),
  ]);
  const slots = current
    ? shiftSlotsByDays(
        current.slots,
        7,
        nextBounds.weekStart,
        nextBounds.weekEnd,
        calendar,
      )
    : [];
  const existing = await db.rosterWeek.findUnique({
    where: { weekStart: nextBounds.weekStart },
    select: { id: true, status: true },
  });
  if (existing) {
    if (existing.status === "PUBLISHED") {
      throw new Error(ROSTER_ERRORS.RESET_PUBLISHED);
    }
    await replaceWeekSlots(db, existing.id, slots);
    const week = await db.rosterWeek.findUniqueOrThrow({
      where: { id: existing.id },
      include: weekInclude,
    });
    return toWeek(week);
  }
  const week = await db.rosterWeek.create({
    data: {
      weekStart: nextBounds.weekStart,
      weekEnd: nextBounds.weekEnd,
      ...rosterWeekIsoFields(nextBounds.weekStart),
      status: "DRAFT",
      createdById: input.actorId,
      slots: {
        create: slots,
      },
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

export type RosterCsvImportReport = {
  placedCount: number;
  unmatched: RosterCsvUnmatched[];
  leavePlacements: Array<{
    name: string;
    employeeId: string;
    dates: string[];
  }>;
};

export async function importNextWeekRoster(
  db: Db,
  input: {
    actorId: string;
    csv?: string;
    file?: RosterImportFile;
    now?: Date;
  },
): Promise<RosterCsvImportReport> {
  await ensureDefaultShifts(db);
  await ensureStandingRoster(db, input);
  const rows = input.file
    ? readRosterSpreadsheetRows(input.file)
    : readRosterSpreadsheetRows({
        name: "import.csv",
        buffer: Buffer.from(input.csv ?? "", "utf-8"),
      });
  const parsed = parseRosterImportRows(rows);
  const [shifts, people] = await Promise.all([
    listShifts(db),
    db.user.findMany({
      where: { accountStatus: "ACTIVE" },
      select: { id: true, name: true, employeeId: true, role: true },
    }),
  ]);
  const matched = matchRosterCsv({ parsed, shifts, people });
  if (matched.placements.length === 0) {
    throw new Error(ROSTER_ERRORS.CSV_NO_MATCHES);
  }
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const nextBounds = nextWeekBounds(weekBoundsContaining(today));
  let week = await db.rosterWeek.findUnique({
    where: { weekStart: nextBounds.weekStart },
  });
  if (week?.status === "PUBLISHED") {
    throw new Error(ROSTER_ERRORS.CSV_NEXT_WEEK_PUBLISHED);
  }
  if (!week) {
    week = await db.rosterWeek.create({
      data: {
        weekStart: nextBounds.weekStart,
        weekEnd: nextBounds.weekEnd,
        ...rosterWeekIsoFields(nextBounds.weekStart),
        status: "DRAFT",
        createdById: input.actorId,
      },
    });
  }
  const [calendar, leaveKeyList] = await Promise.all([
    loadWorkingCalendar(db, nextBounds.weekStart, nextBounds.weekEnd),
    listApprovedLeaveKeys(
      db,
      matched.placements.map((row) => row.userId),
      nextBounds.weekStart,
      nextBounds.weekEnd,
    ),
  ]);
  const leaveKeys = new Set(leaveKeyList);
  const weekDays = eachDayOfWeek(nextBounds.weekStart);
  const weekdayToDate = new Map<RosterWeekdayKey, Date>(
    ROSTER_WEEKDAY_KEYS.map((weekday, index) => [
      weekday,
      weekDays[index] ?? nextBounds.weekStart,
    ]),
  );
  const workDates = weekDays.filter((day) => !calendar.isClosed(day));
  const slotRows = matched.placements.flatMap((placement) =>
    resolveImportPlacementDates(placement, workDates, calendar, weekdayToDate),
  );
  await db.rosterSlot.deleteMany({ where: { rosterWeekId: week.id } });
  if (slotRows.length > 0) {
    await db.rosterSlot.createMany({
      data: slotRows.map((slot) => ({
        rosterWeekId: week.id,
        userId: slot.userId,
        shiftId: slot.shiftId,
        workDate: slot.workDate,
      })),
    });
  }
  const leaveByUser = new Map<
    string,
    { name: string; employeeId: string; dates: Set<string> }
  >();
  for (const slot of slotRows) {
    const dayKey = dateKey(slot.workDate);
    if (!leaveKeys.has(leaveAssignmentKey(slot.userId, dayKey))) {
      continue;
    }
    const existing = leaveByUser.get(slot.userId);
    if (existing) {
      existing.dates.add(dayKey);
      continue;
    }
    leaveByUser.set(slot.userId, {
      name: slot.name,
      employeeId: slot.employeeId,
      dates: new Set([dayKey]),
    });
  }
  const placedCount = new Set(matched.placements.map((row) => row.userId)).size;
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "ROSTER_CSV_IMPORTED",
      details: {
        weekStart: dateKey(nextBounds.weekStart),
        placedCount,
        unmatchedCount: matched.unmatched.length,
      },
    },
  });
  return {
    placedCount,
    unmatched: matched.unmatched,
    leavePlacements: [...leaveByUser.values()].map((row) => ({
      name: row.name,
      employeeId: row.employeeId,
      dates: [...row.dates].sort(),
    })),
  };
}

function resolveImportPlacementDates(
  placement: RosterCsvPlacement,
  workDates: Date[],
  calendar: WorkingCalendar,
  weekdayToDate: Map<RosterWeekdayKey, Date>,
): Array<{
  userId: string;
  shiftId: string;
  workDate: Date;
  name: string;
  employeeId: string;
}> {
  if (placement.weekday) {
    const day = weekdayToDate.get(placement.weekday);
    if (!day || calendar.isClosed(day)) {
      return [];
    }
    return [
      {
        userId: placement.userId,
        shiftId: placement.shiftId,
        workDate: day,
        name: placement.name,
        employeeId: placement.employeeId,
      },
    ];
  }
  return workDates.map((day) => ({
    userId: placement.userId,
    shiftId: placement.shiftId,
    workDate: day,
    name: placement.name,
    employeeId: placement.employeeId,
  }));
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
  await writeStandingPlan(db, patternFromSlots(published.slots));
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
    now?: Date;
  },
): Promise<void> {
  await ensureDefaultShifts(db);
  const week = await requireEditableWeek(db, input.weekId, input.now);
  const workDate = parseDateKey(input.workDate);
  if (!isDateInRange(workDate, week.weekStart, week.weekEnd)) {
    throw new Error(ROSTER_ERRORS.DATE_OUTSIDE_WEEK);
  }
  const calendar = await loadWorkingCalendar(db, workDate, workDate);
  if (
    isWeeklyHolidayWeekday(workDate) &&
    !calendar.weeklyHolidayWorkingDates.has(dateKey(workDate))
  ) {
    throw new Error(ROSTER_ERRORS.WEEKLY_HOLIDAY);
  }
  if (calendar.companyHolidayDates.has(dateKey(workDate))) {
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

export async function setWeeklyHolidayEnabled(
  db: Db,
  input: { actorId: string; date: string; enabled: boolean; now?: Date },
): Promise<void> {
  const actor = await db.user.findFirst({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor || actor.role !== "ADMIN") {
    throw new Error(ROSTER_ERRORS.NOT_ADMIN);
  }
  const workDate = parseDateKey(input.date);
  if (!isWeeklyHolidayWeekday(workDate)) {
    throw new Error(ROSTER_ERRORS.WEEKLY_HOLIDAY_NOT_SUNDAY);
  }
  const bounds = weekBoundsContaining(workDate);
  const week = await findWeekByStart(db, bounds.weekStart);
  if (!week) {
    throw new Error(ROSTER_ERRORS.NOT_FOUND);
  }
  await requireEditableWeek(db, week.id, input.now);
  if (input.enabled) {
    await db.weeklyHolidayWorkingDay.deleteMany({ where: { date: workDate } });
    const deleted = await db.rosterSlot.deleteMany({ where: { workDate } });
    await db.auditLog.create({
      data: {
        actorId: actor.id,
        targetId: actor.id,
        action: "WEEKLY_HOLIDAY_ENABLED",
        details: {
          date: dateKey(workDate),
          unassigned: deleted.count,
        },
      },
    });
    return;
  }
  await db.weeklyHolidayWorkingDay.upsert({
    where: { date: workDate },
    create: { date: workDate, createdById: actor.id },
    update: {},
  });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "WEEKLY_HOLIDAY_DISABLED",
      details: { date: dateKey(workDate) },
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
): Promise<RosterHistoryRecord[]> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const weeks = await db.rosterWeek.findMany({
    where: { status: "PUBLISHED", weekEnd: { lt: today } },
    include: weekInclude,
    orderBy: [{ isoWeekYear: "desc" }, { isoWeek: "desc" }],
  });
  return Promise.all(weeks.map(async (storedWeek) => {
    const week = toWeek(storedWeek);
    const start = parseDateKey(week.weekStart);
    const end = parseDateKey(week.weekEnd);
    const peopleIds = [...new Set(week.slots.map((slot) => slot.userId))];
    const [approvedLeaveKeys, approvedOvertime, calendar] = await Promise.all([
      listApprovedLeaveKeys(db, peopleIds, start, end),
      listApprovedOvertime(db, peopleIds, start, end),
      loadWorkingCalendar(db, start, end),
    ]);
    return {
      ...week,
      approvedLeaveKeys,
      approvedOvertime,
      companyHolidays: [...calendar.companyHolidays],
      weeklyHolidayWorkingDates: [...calendar.weeklyHolidayWorkingDates],
    };
  }));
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
