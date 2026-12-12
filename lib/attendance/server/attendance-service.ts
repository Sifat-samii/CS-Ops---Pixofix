import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  eachDayInclusive,
  parseDateKey,
  WEEKLY_HOLIDAY_WEEKDAY_LABEL,
} from "../../hr/calendar";
import { loadWorkingCalendar } from "../../hr/working-calendar";
import { listShifts } from "../../roster/server/roster-service";
import {
  attendanceTags,
  formatClockTime,
  formatDurationMinutes,
  isLate,
  isLeftEarly,
  lateDurationMinutes,
  leftEarlyDurationMinutes,
  isWithinPresentWindow,
  shiftWindow,
  workingMinutes,
  type ShiftWindow,
} from "../domain/clock";
import { ATTENDANCE_ERRORS } from "../domain/errors";
import {
  ATTENDANCE_RANGE_MAX_DAYS,
  matchesAttendanceSearch,
  matchesShiftFilter,
  summarizeAttendance,
  type AttendanceCounts,
} from "../domain/filters";
import {
  suggestAttendanceStatus,
  type AttendanceStatus,
} from "../domain/status";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { netWorkingMinutes, sumStatusMinutes } from "../../availability/domain/intervals";
import { drainQueue } from "../../tickets/server/assignment-service";
import { countAssignedWorkTickets } from "../../tickets/server/assignment-service";
import { blocksSignOff } from "../../handover/server/handover-service";
import {
  closeOpenIntervals,
  openOnlineOnClockIn,
} from "../../availability/server/availability-service";
import {
  endOpenOvertimeRun,
  loadOpenShiftBoundary,
  reconcileShiftBoundaries,
} from "./shift-boundary-service";

type Db = PrismaClient | Prisma.TransactionClient;

type SlotClock = {
  shiftId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
};

export type AttendancePersonRow = {
  userId: string;
  name: string;
  employeeId: string;
  role: "ADMIN" | "CS_EXECUTIVE";
  workDate: string;
  status: AttendanceStatus;
  source: "AUTO" | "ADMIN";
  suggestedStatus: AttendanceStatus;
  isRostered: boolean;
  hasApprovedLeave: boolean;
  shiftId: string | null;
  shiftName: string | null;
  loginAt: string | null;
  signOffAt: string | null;
  lateAt: string | null;
  leftEarlyAt: string | null;
  working: string | null;
  breakTime: string | null;
  busyTime: string | null;
  tags: string[];
};

export type AttendanceBoardCounts = AttendanceCounts & {
  late: number;
  earlyLeave: number;
  ot: number;
};

export type AttendanceBoard = {
  today: string;
  from: string;
  to: string;
  search: string;
  shiftFilter: string;
  shifts: Array<{ id: string; name: string }>;
  rows: AttendancePersonRow[];
  counts: AttendanceBoardCounts;
  companyHolidayName: string | null;
  weeklyHolidayName: string | null;
};

export type AttendanceHistoryDay = {
  workDate: string;
  present: number;
  absent: number;
  leave: number;
};

export type ClockOvertimeNotice = "none" | "started" | "ended";

export type ClockMenuState = {
  action: "hidden" | "present" | "signOff" | "signedOff" | "unavailable" | "shiftEnd";
  assignedTicketCount: number;
  blocksSignOff: boolean;
  shiftName: string | null;
  message: string | null;
  overtimeNotice: ClockOvertimeNotice;
};

export type AttendanceDayRecord = {
  userId: string;
  workDate: string;
  status: AttendanceStatus;
  firstLoginAt: Date | null;
  clockInAt: Date | null;
  signOffAt: Date | null;
};

export async function getAttendanceBoard(
  db: Db,
  input: {
    workDate?: string;
    from?: string;
    to?: string;
    search?: string;
    shiftFilter?: string;
    now?: Date;
  },
): Promise<AttendanceBoard> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const singleDay = input.workDate?.trim()
    ? parseDateKey(input.workDate)
    : today;
  const from = input.from?.trim() ? parseDateKey(input.from) : singleDay;
  const to = input.to?.trim() ? parseDateKey(input.to) : singleDay;
  if (to.getTime() < from.getTime()) {
    throw new Error(ATTENDANCE_ERRORS.INVALID_RANGE);
  }
  const days = eachDayInclusive(from, to);
  if (days.length > ATTENDANCE_RANGE_MAX_DAYS) {
    throw new Error(ATTENDANCE_ERRORS.RANGE_TOO_LONG);
  }
  const search = input.search?.trim() ?? "";
  const shiftFilter = input.shiftFilter?.trim() || "all";
  const people = await db.user.findMany({
    where: { accountStatus: "ACTIVE", role: "CS_EXECUTIVE" },
    select: { id: true, name: true, employeeId: true, role: true },
    orderBy: [{ name: "asc" }, { employeeId: "asc" }],
  });
  const [slots, leaves, saved, shifts, calendar, intervals, overtimeUsers] =
    await Promise.all([
    db.rosterSlot.findMany({
      where: { workDate: { gte: from, lte: to } },
      select: {
        userId: true,
        workDate: true,
        shiftId: true,
        shift: { select: { name: true, startTime: true, endTime: true } },
      },
    }),
    db.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        startDate: { lte: to },
        endDate: { gte: from },
      },
      select: { userId: true, startDate: true, endDate: true },
    }),
    db.attendanceDay.findMany({
      where: { workDate: { gte: from, lte: to } },
    }),
    listShifts(db),
    loadWorkingCalendar(db, from, to),
    db.availabilityInterval.findMany({
      where: { workDate: { gte: from, lte: to } },
    }),
    db.overtimeEntry.findMany({
      where: {
        workDate: { gte: from, lte: to },
        status: { in: ["PENDING", "APPROVED"] },
        shiftId: { not: null },
      },
      select: { userId: true, workDate: true },
    }),
  ]);
  const overtimeKeys = new Set(
    overtimeUsers.map((entry) => `${entry.userId}:${dateKey(entry.workDate)}`),
  );
  const slotByUserDate = new Map(
    slots.map((slot) => [
      `${slot.userId}:${dateKey(slot.workDate)}`,
      {
        shiftId: slot.shiftId,
        shiftName: slot.shift.name,
        startTime: slot.shift.startTime,
        endTime: slot.shift.endTime,
      } satisfies SlotClock,
    ]),
  );
  const savedByUserDate = new Map(
    saved.map((row) => [`${row.userId}:${dateKey(row.workDate)}`, row]),
  );
  const missing: Array<{
    userId: string;
    workDate: Date;
    status: AttendanceStatus;
  }> = [];
  const stale: Array<{ id: string; status: AttendanceStatus }> = [];
  const rows: AttendancePersonRow[] = [];

  for (const day of days) {
    const dayKey = dateKey(day);
    if (calendar.isClosed(day)) {
      continue;
    }
    for (const person of people) {
      const key = `${person.id}:${dayKey}`;
      const slot = slotByUserDate.get(key);
      const hasApprovedLeave = leaves.some(
        (request) =>
          request.userId === person.id &&
          request.startDate.getTime() <= day.getTime() &&
          request.endDate.getTime() >= day.getTime(),
      );
      const suggestedStatus = suggestAttendanceStatus({
        hasApprovedLeave,
        isRostered: Boolean(slot),
      });
      if (!suggestedStatus) {
        continue;
      }
      const existing = savedByUserDate.get(key);
      const writable = day.getTime() <= today.getTime();
      const autoUnclocked =
        existing?.source === "AUTO" && !existing.clockInAt;
      if (!existing && writable) {
        missing.push({
          userId: person.id,
          workDate: day,
          status: suggestedStatus,
        });
      } else if (autoUnclocked && existing.status !== suggestedStatus) {
        stale.push({ id: existing.id, status: suggestedStatus });
      }
      const status =
        !existing || autoUnclocked ? suggestedStatus : existing.status;
      if (
        !matchesAttendanceSearch(person.name, person.employeeId, search) ||
        !matchesShiftFilter(slot?.shiftId ?? null, shiftFilter)
      ) {
        continue;
      }
      const window = slot ? shiftWindow(day, slot.startTime, slot.endTime) : null;
      rows.push({
        userId: person.id,
        name: person.name,
        employeeId: person.employeeId,
        role: person.role,
        workDate: dayKey,
        status,
        source: existing?.source ?? "AUTO",
        suggestedStatus,
        isRostered: Boolean(slot),
        hasApprovedLeave,
        shiftId: slot?.shiftId ?? null,
        shiftName: slot?.shiftName ?? null,
        ...clockDisplay(
          existing ?? null,
          window,
          hasApprovedLeave,
          intervals.filter(
            (interval) =>
              interval.userId === person.id &&
              dateKey(interval.workDate) === dayKey,
          ),
          input.now ?? new Date(),
        ),
      });
    }
  }

  if (missing.length > 0) {
    await db.attendanceDay.createMany({
      data: missing.map((row) => ({
        userId: row.userId,
        workDate: row.workDate,
        status: row.status,
        source: "AUTO",
      })),
      skipDuplicates: true,
    });
  }
  for (const row of stale) {
    await db.attendanceDay.updateMany({
      where: { id: row.id, source: "AUTO", clockInAt: null },
      data: { status: row.status },
    });
  }

  const statusCounts = summarizeAttendance(rows.map((row) => row.status));
  return {
    today: dateKey(today),
    from: dateKey(from),
    to: dateKey(to),
    search,
    shiftFilter,
    shifts: shifts.map((shift) => ({ id: shift.id, name: shift.name })),
    rows,
    counts: {
      ...statusCounts,
      late: rows.filter((row) => row.tags.some((tag) => tag.startsWith("Late ")))
        .length,
      earlyLeave: rows.filter((row) =>
        row.tags.some((tag) => tag.startsWith("Left early ")),
      ).length,
      ot: rows.filter((row) => overtimeKeys.has(`${row.userId}:${row.workDate}`))
        .length,
    },
    companyHolidayName:
      from.getTime() === to.getTime()
        ? calendar.companyHolidayName(from)
        : null,
    weeklyHolidayName:
      from.getTime() === to.getTime() &&
      calendar.isClosed(from) &&
      !calendar.companyHolidayDates.has(dateKey(from))
        ? WEEKLY_HOLIDAY_WEEKDAY_LABEL
        : null,
  };
}

export async function listAttendanceHistory(
  db: Db,
  input: { now?: Date; days?: number } = {},
): Promise<AttendanceHistoryDay[]> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const days = input.days ?? 14;
  const start = addUtcDays(today, -(days - 1));
  const rows = await db.attendanceDay.findMany({
    where: { workDate: { gte: start, lt: today } },
  });
  const byDate = new Map<string, AttendanceHistoryDay>();
  for (let cursor = start; cursor.getTime() < today.getTime(); cursor = addUtcDays(cursor, 1)) {
    byDate.set(dateKey(cursor), {
      workDate: dateKey(cursor),
      present: 0,
      absent: 0,
      leave: 0,
    });
  }
  for (const row of rows) {
    const summary = byDate.get(dateKey(row.workDate));
    if (!summary) {
      continue;
    }
    if (row.status === "PRESENT") summary.present += 1;
    if (row.status === "ABSENT") summary.absent += 1;
    if (row.status === "LEAVE") summary.leave += 1;
  }
  return [...byDate.values()]
    .reverse()
    .filter((day) => day.present + day.absent + day.leave > 0);
}

export type MonthlyAttendanceDayDetail = {
  status: AttendanceStatus;
  shiftId: string | null;
  shiftName: string | null;
  shiftStartTime: string | null;
  shiftEndTime: string | null;
  shiftSortOrder: number | null;
  clockInAt: string | null;
  signOffAt: string | null;
  lateMinutes: number;
  leftEarlyMinutes: number;
  breakMinutes: number;
  workingMinutes: number;
  overtimeMinutes: number;
};

export type MonthlyAttendancePerson = {
  userId: string;
  name: string;
  employeeId: string;
  present: number;
  absent: number;
  leave: number;
  recordedDays: number;
  attendanceRate: number | null;
  clockedMinutes: number;
  lateDays: number;
  earlyLeaveDays: number;
  breakDays: number;
  breakMinutes: number;
  workingMinutes: number;
  overtimeDays: number;
  overtimeMinutes: number;
  days: Record<string, AttendanceStatus>;
  dayDetails: Record<string, MonthlyAttendanceDayDetail>;
};

export type MonthlyAttendanceRecord = {
  month: string;
  monthLabel: string;
  from: string;
  to: string;
  days: string[];
  people: MonthlyAttendancePerson[];
  totals: { present: number; absent: number; leave: number; recordedDays: number; clockedMinutes: number };
};

export async function getMonthlyAttendanceRecord(
  db: Db,
  input: { month?: string; now?: Date } = {},
): Promise<MonthlyAttendanceRecord> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const month = parseAttendanceMonth(input.month, today);
  const from = new Date(Date.UTC(month.year, month.monthIndex, 1));
  const to = new Date(Date.UTC(month.year, month.monthIndex + 1, 0));
  const days = eachDayInclusive(from, to).map(dateKey);
  const [people, records, slots, intervals, overtimeEntries] = await Promise.all([
    db.user.findMany({
      where: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
      select: { id: true, name: true, employeeId: true },
      orderBy: [{ name: "asc" }, { employeeId: "asc" }],
    }),
    db.attendanceDay.findMany({
      where: { workDate: { gte: from, lte: to } },
      select: { userId: true, workDate: true, status: true, clockInAt: true, signOffAt: true },
    }),
    db.rosterSlot.findMany({
      where: { workDate: { gte: from, lte: to } },
      select: {
        userId: true,
        workDate: true,
        shiftId: true,
        shift: { select: { name: true, startTime: true, endTime: true, sortOrder: true } },
      },
    }),
    db.availabilityInterval.findMany({
      where: { workDate: { gte: from, lte: to } },
      select: { userId: true, workDate: true, status: true, startedAt: true, endedAt: true },
    }),
    db.overtimeEntry.findMany({
      where: { workDate: { gte: from, lte: to }, status: { in: ["PENDING", "APPROVED"] }, shiftId: { not: null } },
      select: { userId: true, workDate: true, shiftId: true, extraMinutes: true },
    }),
  ]);

  const recordsByUser = new Map<string, typeof records>();
  for (const record of records) {
    recordsByUser.set(record.userId, [...(recordsByUser.get(record.userId) ?? []), record]);
  }
  const slotByUserDate = new Map(
    slots.map((slot) => [`${slot.userId}:${dateKey(slot.workDate)}`, slot]),
  );
  const intervalsByUserDate = new Map<string, typeof intervals>();
  for (const interval of intervals) {
    const key = `${interval.userId}:${dateKey(interval.workDate)}`;
    intervalsByUserDate.set(key, [...(intervalsByUserDate.get(key) ?? []), interval]);
  }
  const overtimeByUserDateShift = new Map<string, number>();
  for (const entry of overtimeEntries) {
    if (!entry.shiftId) continue;
    const key = `${entry.userId}:${dateKey(entry.workDate)}:${entry.shiftId}`;
    overtimeByUserDateShift.set(key, (overtimeByUserDateShift.get(key) ?? 0) + entry.extraMinutes);
  }

  const summaries = people.map((person) => {
    const personalRecords = recordsByUser.get(person.id) ?? [];
    const daysByDate: Record<string, AttendanceStatus> = {};
    const dayDetails: Record<string, MonthlyAttendanceDayDetail> = {};
    let present = 0;
    let absent = 0;
    let leave = 0;
    let clockedMinutes = 0;
    let lateDays = 0;
    let earlyLeaveDays = 0;
    let breakDays = 0;
    let breakMinutes = 0;
    let workingMinutesTotal = 0;
    let overtimeDays = 0;
    let overtimeMinutes = 0;

    for (const record of personalRecords) {
      const workDate = dateKey(record.workDate);
      const key = `${person.id}:${workDate}`;
      const slot = slotByUserDate.get(key);
      const window = slot ? shiftWindow(record.workDate, slot.shift.startTime, slot.shift.endTime) : null;
      const elapsedMinutes = record.clockInAt && record.signOffAt ? Math.max(0, workingMinutes(record.clockInAt, record.signOffAt)) : 0;
      const dayBreakMinutes = record.clockInAt && record.signOffAt
        ? sumStatusMinutes(intervalsByUserDate.get(key) ?? [], "ON_BREAK", record.clockInAt, record.signOffAt)
        : 0;
      const dayWorkingMinutes = netWorkingMinutes(elapsedMinutes, dayBreakMinutes);
      const dayLateMinutes = window && record.clockInAt && isLate(record.clockInAt, window)
        ? lateDurationMinutes(record.clockInAt, window)
        : 0;
      const dayLeftEarlyMinutes = window && record.signOffAt && isLeftEarly(record.signOffAt, window)
        ? leftEarlyDurationMinutes(record.signOffAt, window)
        : 0;
      const dayOvertimeMinutes = slot
        ? overtimeByUserDateShift.get(`${key}:${slot.shiftId}`) ?? 0
        : 0;

      daysByDate[workDate] = record.status;
      dayDetails[workDate] = {
        status: record.status,
        shiftId: slot?.shiftId ?? null,
        shiftName: slot?.shift.name ?? null,
        shiftStartTime: slot?.shift.startTime ?? null,
        shiftEndTime: slot?.shift.endTime ?? null,
        shiftSortOrder: slot?.shift.sortOrder ?? null,
        clockInAt: record.clockInAt ? formatClockTime(record.clockInAt) : null,
        signOffAt: record.signOffAt ? formatClockTime(record.signOffAt) : null,
        lateMinutes: dayLateMinutes,
        leftEarlyMinutes: dayLeftEarlyMinutes,
        breakMinutes: dayBreakMinutes,
        workingMinutes: dayWorkingMinutes,
        overtimeMinutes: dayOvertimeMinutes,
      };

      if (record.status === "PRESENT") present += 1;
      if (record.status === "ABSENT") absent += 1;
      if (record.status === "LEAVE") leave += 1;
      clockedMinutes += elapsedMinutes;
      breakMinutes += dayBreakMinutes;
      workingMinutesTotal += dayWorkingMinutes;
      overtimeMinutes += dayOvertimeMinutes;
      if (dayLateMinutes > 0) lateDays += 1;
      if (dayLeftEarlyMinutes > 0) earlyLeaveDays += 1;
      if (dayBreakMinutes > 0) breakDays += 1;
      if (dayOvertimeMinutes > 0) overtimeDays += 1;
    }

    const attendanceBase = present + absent;
    return {
      userId: person.id,
      name: person.name,
      employeeId: person.employeeId,
      present,
      absent,
      leave,
      recordedDays: personalRecords.length,
      attendanceRate: attendanceBase ? Math.round((present / attendanceBase) * 100) : null,
      clockedMinutes,
      lateDays,
      earlyLeaveDays,
      breakDays,
      breakMinutes,
      workingMinutes: workingMinutesTotal,
      overtimeDays,
      overtimeMinutes,
      days: daysByDate,
      dayDetails,
    } satisfies MonthlyAttendancePerson;
  });

  return {
    month: `${month.year}-${String(month.monthIndex + 1).padStart(2, "0")}`,
    monthLabel: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(from),
    from: dateKey(from),
    to: dateKey(to),
    days,
    people: summaries,
    totals: summaries.reduce((totals, person) => ({
      present: totals.present + person.present,
      absent: totals.absent + person.absent,
      leave: totals.leave + person.leave,
      recordedDays: totals.recordedDays + person.recordedDays,
      clockedMinutes: totals.clockedMinutes + person.clockedMinutes,
    }), { present: 0, absent: 0, leave: 0, recordedDays: 0, clockedMinutes: 0 }),
  };
}
function parseAttendanceMonth(value: string | undefined, fallback: Date): { year: number; monthIndex: number } {
  const match = value ? /^(\d{4})-(\d{2})$/.exec(value) : null;
  if (!match) return { year: fallback.getUTCFullYear(), monthIndex: fallback.getUTCMonth() };
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return { year: fallback.getUTCFullYear(), monthIndex: fallback.getUTCMonth() };
  return { year, monthIndex };
}
export async function clockIn(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<AttendanceDayRecord> {
  const now = input.now ?? new Date();
  await reconcileShiftBoundaries(db as PrismaClient, now);
  const actor = await requireExecutive(db, input.actorId);
  const open = await findOpenAttendance(db, actor.id);
  if (open) {
    throw new Error(ATTENDANCE_ERRORS.ALREADY_CLOCKED_IN);
  }
  const candidate = await resolveClockCandidate(db, actor.id, now);
  if (candidate.kind === "leave") {
    throw new Error(ATTENDANCE_ERRORS.ON_LEAVE);
  }
  if (candidate.kind === "outside") {
    throw new Error(ATTENDANCE_ERRORS.OUTSIDE_SHIFT);
  }
  if (candidate.kind === "none") {
    throw new Error(ATTENDANCE_ERRORS.NOT_ROSTERED);
  }
  const existing = await db.attendanceDay.findUnique({
    where: {
      userId_workDate: { userId: actor.id, workDate: candidate.workDate },
    },
  });
  if (existing?.signOffAt) {
    throw new Error(ATTENDANCE_ERRORS.ALREADY_SIGNED_OFF);
  }
  if (existing?.clockInAt) {
    throw new Error(ATTENDANCE_ERRORS.ALREADY_CLOCKED_IN);
  }
  const row = existing
    ? await db.attendanceDay.update({
        where: { id: existing.id },
        data: { status: "PRESENT", clockInAt: now, updatedById: actor.id },
      })
    : await db.attendanceDay.create({
        data: {
          userId: actor.id,
          workDate: candidate.workDate,
          status: "PRESENT",
          source: "AUTO",
          clockInAt: now,
          updatedById: actor.id,
        },
      });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "ATTENDANCE_CLOCK_IN",
      details: { workDate: dateKey(candidate.workDate) },
    },
  });
  await openOnlineOnClockIn(db, {
    userId: actor.id,
    workDate: candidate.workDate,
    now,
  });
  await drainQueue(db as PrismaClient, { now });
  return toDayRecord(row);
}

export async function signOff(
  db: Db,
  input: { actorId: string; now?: Date },
): Promise<AttendanceDayRecord> {
  const now = input.now ?? new Date();
  await reconcileShiftBoundaries(db as PrismaClient, now);
  const actor = await requireExecutive(db, input.actorId);
  const latest = await db.attendanceDay.findFirst({
    where: { userId: actor.id, clockInAt: { not: null } },
    orderBy: { workDate: "desc" },
  });
  if (!latest) {
    throw new Error(ATTENDANCE_ERRORS.NOT_CLOCKED_IN);
  }
  if (latest.signOffAt) {
    throw new Error(ATTENDANCE_ERRORS.ALREADY_SIGNED_OFF);
  }
  const [openAssignedCount, pendingHandoverCount] = await Promise.all([
    countAssignedWorkTickets(db, actor.id),
    db.ticketHandover.count({
      where: { fromUserId: actor.id, status: "PENDING" },
    }),
  ]);
  if (blocksSignOff({ openAssignedCount, pendingHandoverCount })) {
    throw new Error(ATTENDANCE_ERRORS.OPEN_WORK);
  }
  await endOpenOvertimeRun(db, {
    userId: actor.id,
    workDate: latest.workDate,
    now,
  });
  const row = await db.attendanceDay.update({
    where: { id: latest.id },
    data: { signOffAt: now, updatedById: actor.id },
  });
  await closeOpenIntervals(db, actor.id, now);
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "ATTENDANCE_SIGN_OFF",
      details: { workDate: dateKey(latest.workDate) },
    },
  });
  return toDayRecord(row);
}

export async function snapshotFirstAttendanceLogin(
  db: Db,
  input: { userId: string; at: Date },
): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true, role: true },
  });
  if (!user || user.role !== "CS_EXECUTIVE") {
    return;
  }
  const candidate = await resolveClockCandidate(db, user.id, input.at);
  if (candidate.kind !== "present") {
    return;
  }
  const existing = await db.attendanceDay.findUnique({
    where: {
      userId_workDate: { userId: user.id, workDate: candidate.workDate },
    },
  });
  if (existing?.firstLoginAt) {
    return;
  }
  if (existing) {
    await db.attendanceDay.update({
      where: { id: existing.id },
      data: { firstLoginAt: input.at },
    });
    return;
  }
  await db.attendanceDay.create({
    data: {
      userId: user.id,
      workDate: candidate.workDate,
      status: "ABSENT",
      source: "AUTO",
      firstLoginAt: input.at,
    },
  });
}

export async function getClockMenuState(
  db: Db,
  input: { userId: string; now?: Date },
): Promise<ClockMenuState> {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true, role: true },
  });
  if (!user || user.role !== "CS_EXECUTIVE") {
    return {
      action: "hidden",
      assignedTicketCount: 0,
      blocksSignOff: false,
      shiftName: null,
      message: null,
      overtimeNotice: "none",
    };
  }
  const now = input.now ?? new Date();
  await reconcileShiftBoundaries(db as PrismaClient, now, { userId: user.id });
  const boundary = await loadOpenShiftBoundary(db, user.id, now);
  if (boundary.open) {
    const [assignedTicketCount, pendingHandoverCount] = await Promise.all([
      countAssignedWorkTickets(db, user.id),
      db.ticketHandover.count({
        where: { fromUserId: user.id, status: "PENDING" },
      }),
    ]);
    const blocks = blocksSignOff({
      openAssignedCount: assignedTicketCount,
      pendingHandoverCount,
    });
    if (
      boundary.shiftEnded &&
      !boundary.overtimeRunning &&
      boundary.overtimeNotice !== "ended"
    ) {
      return {
        action: "shiftEnd",
        assignedTicketCount,
        blocksSignOff: blocks,
        shiftName: boundary.slot?.shiftName ?? null,
        message: null,
        overtimeNotice: "none",
      };
    }
    return {
      action: "signOff",
      assignedTicketCount,
      blocksSignOff: blocks,
      shiftName: boundary.slot?.shiftName ?? null,
      message:
        boundary.overtimeNotice === "started"
          ? "Your overtime has started"
          : null,
      overtimeNotice: boundary.overtimeNotice,
    };
  }
  const candidate = await resolveClockCandidate(db, user.id, now);
  if (candidate.kind === "present") {
    const existing = await db.attendanceDay.findUnique({
      where: {
        userId_workDate: { userId: user.id, workDate: candidate.workDate },
      },
    });
    if (existing?.signOffAt) {
      return {
        action: "signedOff",
        assignedTicketCount: 0,
        blocksSignOff: false,
        shiftName: candidate.shiftName,
        message: "Signed off",
        overtimeNotice: "none",
      };
    }
    return {
      action: "present",
      assignedTicketCount: 0,
      blocksSignOff: false,
      shiftName: candidate.shiftName,
      message: null,
      overtimeNotice: "none",
    };
  }
  return {
    action: "unavailable",
    assignedTicketCount: 0,
    blocksSignOff: false,
    shiftName: null,
    message: "No shift to clock in.",
    overtimeNotice: "none",
  };
}

function clockDisplay(
  existing: {
    firstLoginAt: Date | null;
    clockInAt: Date | null;
    signOffAt: Date | null;
  } | null,
  window: ShiftWindow | null,
  hasApprovedLeave: boolean,
  intervals: Array<{
    status: "ONLINE" | "BUSY" | "ON_BREAK";
    startedAt: Date;
    endedAt: Date | null;
  }>,
  now: Date,
): Pick<
  AttendancePersonRow,
  | "loginAt"
  | "signOffAt"
  | "lateAt"
  | "leftEarlyAt"
  | "working"
  | "breakTime"
  | "busyTime"
  | "tags"
> {
  const clockInAt = existing?.clockInAt ?? null;
  const signedOffAt = existing?.signOffAt ?? null;
  const tags = window
    ? attendanceTags({
        clockInAt,
        signOffAt: signedOffAt,
        hasApprovedLeave,
        window,
      })
    : hasApprovedLeave
      ? ["On leave"]
      : [];
  const windowStart = clockInAt ?? now;
  const windowEnd = signedOffAt ?? now;
  const breakMinutes = clockInAt
    ? sumStatusMinutes(intervals, "ON_BREAK", windowStart, windowEnd)
    : 0;
  const busyMinutes = clockInAt
    ? sumStatusMinutes(intervals, "BUSY", windowStart, windowEnd)
    : 0;
  const elapsed =
    clockInAt && signedOffAt ? workingMinutes(clockInAt, signedOffAt) : null;
  return {
    loginAt: existing?.firstLoginAt ? formatClockTime(existing.firstLoginAt) : null,
    signOffAt: signedOffAt ? formatClockTime(signedOffAt) : null,
    lateAt:
      window && clockInAt && isLate(clockInAt, window)
        ? formatClockTime(clockInAt)
        : null,
    leftEarlyAt:
      window && signedOffAt && isLeftEarly(signedOffAt, window)
        ? formatClockTime(signedOffAt)
        : null,
    working:
      elapsed === null
        ? null
        : formatDurationMinutes(netWorkingMinutes(elapsed, breakMinutes)),
    breakTime:
      clockInAt && breakMinutes > 0
        ? formatDurationMinutes(breakMinutes)
        : null,
    busyTime:
      clockInAt && busyMinutes > 0
        ? formatDurationMinutes(busyMinutes)
        : null,
    tags,
  };
}

async function requireExecutive(db: Db, actorId: string) {
  const actor = await db.user.findUnique({
    where: { id: actorId },
    select: { id: true, role: true },
  });
  if (!actor || actor.role !== "CS_EXECUTIVE") {
    throw new Error(ATTENDANCE_ERRORS.NOT_EXECUTIVE);
  }
  return actor;
}

async function findOpenAttendance(db: Db, userId: string) {
  return db.attendanceDay.findFirst({
    where: { userId, clockInAt: { not: null }, signOffAt: null },
    orderBy: { workDate: "desc" },
  });
}

type ClockCandidate =
  | { kind: "present"; workDate: Date; shiftName: string; window: ShiftWindow }
  | { kind: "leave" }
  | { kind: "outside" }
  | { kind: "none" };

async function resolveClockCandidate(
  db: Db,
  userId: string,
  now: Date,
): Promise<ClockCandidate> {
  const today = calendarDateInTimeZone(now);
  const from = addUtcDays(today, -1);
  const slots = await db.rosterSlot.findMany({
    where: { userId, workDate: { gte: from, lte: today } },
    select: {
      workDate: true,
      shift: { select: { name: true, startTime: true, endTime: true } },
    },
  });
  if (slots.length === 0) {
    return { kind: "none" };
  }
  const calendar = await loadWorkingCalendar(db, from, today);
  const leaves = await db.leaveRequest.findMany({
    where: {
      userId,
      status: "APPROVED",
      startDate: { lte: today },
      endDate: { gte: from },
    },
    select: { startDate: true, endDate: true },
  });
  const inWindow: Array<{
    workDate: Date;
    shiftName: string;
    window: ShiftWindow;
    inProgress: boolean;
  }> = [];
  let sawOutside = false;
  let sawLeave = false;
  for (const slot of slots) {
    if (calendar.isClosed(slot.workDate)) {
      continue;
    }
    const onLeave = leaves.some(
      (request) =>
        request.startDate.getTime() <= slot.workDate.getTime() &&
        request.endDate.getTime() >= slot.workDate.getTime(),
    );
    const window = shiftWindow(
      slot.workDate,
      slot.shift.startTime,
      slot.shift.endTime,
    );
    if (onLeave && isWithinPresentWindow(now, window)) {
      sawLeave = true;
      continue;
    }
    if (isWithinPresentWindow(now, window)) {
      inWindow.push({
        workDate: slot.workDate,
        shiftName: slot.shift.name,
        window,
        inProgress: now.getTime() >= window.start.getTime(),
      });
      continue;
    }
    sawOutside = true;
  }
  if (inWindow.length > 0) {
    inWindow.sort((left, right) => Number(right.inProgress) - Number(left.inProgress));
    const chosen = inWindow[0];
    if (!chosen) {
      return { kind: "none" };
    }
    return {
      kind: "present",
      workDate: chosen.workDate,
      shiftName: chosen.shiftName,
      window: chosen.window,
    };
  }
  if (sawLeave) {
    return { kind: "leave" };
  }
  if (sawOutside) {
    return { kind: "outside" };
  }
  return { kind: "none" };
}

function toDayRecord(row: {
  userId: string;
  workDate: Date;
  status: AttendanceStatus;
  firstLoginAt: Date | null;
  clockInAt: Date | null;
  signOffAt: Date | null;
}): AttendanceDayRecord {
  return {
    userId: row.userId,
    workDate: dateKey(row.workDate),
    status: row.status,
    firstLoginAt: row.firstLoginAt,
    clockInAt: row.clockInAt,
    signOffAt: row.signOffAt,
  };
}

