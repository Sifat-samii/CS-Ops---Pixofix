import { calendarDateInTimeZone, dateKey, parseDateKey } from "../../hr/calendar";
import { loadWorkingCalendar } from "../../hr/working-calendar";
import {
  addLeaveUsage,
  emptyLeaveUsage,
  entitlementsFromRows,
  toLeaveBalanceBuckets,
  type LeaveBalanceBucket,
} from "../domain/balance";
import { LEAVE_BALANCE_TYPES, type LeaveBalanceType } from "../domain/display";
import {
  isLeaveRequestType,
  LEAVE_ERRORS,
  type LeaveRequestStatus,
  type LeaveType,
} from "../domain/errors";
import { fiscalYearContaining, countOverlappingDays } from "../domain/fiscal-year";
import {
  calendarYearInTimeZone,
  hasPublicHolidayOnDate,
  HOLIDAY_ERRORS,
  isWeeklyHolidayDateKey,
  listHolidaysForYear,
  mergeYearHolidays,
  parseCompanyHolidayName,
  todayDateKey,
  type PublicHoliday,
} from "../domain/holidays";
import { rangesOverlap } from "../domain/overlap";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

const leaveInclude = {
  user: {
    select: { id: true, name: true, employeeId: true, role: true },
  },
  reviewer: {
    select: { id: true, name: true, employeeId: true },
  },
} satisfies Prisma.LeaveRequestInclude;

export type LeaveRequestRecord = {
  id: string;
  userId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveRequestStatus;
  reviewNote: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
  user: { id: string; name: string; employeeId: string; role: string };
  reviewer: { id: string; name: string; employeeId: string } | null;
};

function toRecord(
  row: Prisma.LeaveRequestGetPayload<{ include: typeof leaveInclude }>,
): LeaveRequestRecord {
  return {
    id: row.id,
    userId: row.userId,
    leaveType: row.leaveType,
    startDate: dateKey(row.startDate),
    endDate: dateKey(row.endDate),
    reason: row.reason,
    status: row.status,
    reviewNote: row.reviewNote,
    createdAt: row.createdAt,
    reviewedAt: row.reviewedAt,
    user: row.user,
    reviewer: row.reviewer,
  };
}

async function assertNoOverlap(
  db: Db,
  input: { userId: string; startDate: Date; endDate: Date; ignoreId?: string },
): Promise<void> {
  const existing = await db.leaveRequest.findMany({
    where: {
      userId: input.userId,
      status: { in: ["PENDING", "APPROVED"] },
      id: input.ignoreId ? { not: input.ignoreId } : undefined,
    },
    select: { startDate: true, endDate: true },
  });
  for (const row of existing) {
    if (rangesOverlap(input.startDate, input.endDate, row.startDate, row.endDate)) {
      throw new Error(LEAVE_ERRORS.OVERLAP);
    }
  }
}

export async function createLeaveRequest(
  db: Db,
  input: {
    actorId: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
  },
): Promise<LeaveRequestRecord> {
  if (!isLeaveRequestType(input.leaveType)) {
    throw new Error(LEAVE_ERRORS.INVALID_TYPE);
  }
  const reason = input.reason.trim();
  if (reason === "") {
    throw new Error(LEAVE_ERRORS.INVALID_REASON);
  }
  const startDate = parseDateKey(input.startDate);
  const endDate = parseDateKey(input.endDate);
  if (endDate.getTime() < startDate.getTime()) {
    throw new Error(LEAVE_ERRORS.INVALID_RANGE);
  }
  const actor = await db.user.findFirst({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (actor.role !== "CS_EXECUTIVE") {
    throw new Error(LEAVE_ERRORS.ADMIN_CANNOT_REQUEST);
  }
  await assertNoOverlap(db, { userId: actor.id, startDate, endDate });
  const created = await db.leaveRequest.create({
    data: {
      userId: input.actorId,
      leaveType: input.leaveType,
      startDate,
      endDate,
      reason,
    },
    include: leaveInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "LEAVE_REQUESTED",
      details: {
        leaveType: input.leaveType,
        startDate: dateKey(startDate),
        endDate: dateKey(endDate),
      },
    },
  });
  return toRecord(created);
}

export async function listLeaveReviews(db: Db): Promise<LeaveRequestRecord[]> {
  const rows = await db.leaveRequest.findMany({
    where: { status: { in: ["PENDING", "APPROVED", "REJECTED"] } },
    include: leaveInclude,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toRecord);
}

export async function listMyLeaveRequests(
  db: Db,
  userId: string,
): Promise<LeaveRequestRecord[]> {
  const rows = await db.leaveRequest.findMany({
    where: { userId, status: { in: ["PENDING", "APPROVED", "REJECTED"] } },
    include: leaveInclude,
    orderBy: { startDate: "asc" },
  });
  return rows.map(toRecord);
}

export async function listLeaveHistory(
  db: Db,
  input: { userId?: string; now?: Date },
): Promise<LeaveRequestRecord[]> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const rows = await db.leaveRequest.findMany({
    where: {
      userId: input.userId,
      OR: [
        { status: { in: ["REJECTED", "CANCELLED"] } },
        { status: "APPROVED", endDate: { lt: today } },
      ],
    },
    include: leaveInclude,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toRecord);
}

export async function reviewLeaveRequest(
  db: Db,
  input: {
    actorId: string;
    requestId: string;
    decision: "APPROVED" | "REJECTED";
    reviewNote?: string;
  },
): Promise<LeaveRequestRecord> {
  const current = await db.leaveRequest.findUnique({
    where: { id: input.requestId },
  });
  if (!current) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (current.status !== "PENDING") {
    throw new Error(LEAVE_ERRORS.NOT_PENDING);
  }
  if (input.decision === "APPROVED") {
    await assertNoOverlap(db, {
      userId: current.userId,
      startDate: current.startDate,
      endDate: current.endDate,
      ignoreId: current.id,
    });
  }
  const updated = await db.leaveRequest.update({
    where: { id: current.id },
    data: {
      status: input.decision,
      reviewerId: input.actorId,
      reviewedAt: new Date(),
      reviewNote: input.reviewNote?.trim() || null,
    },
    include: leaveInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: current.userId,
      action: "LEAVE_REVIEWED",
      details: { requestId: current.id, decision: input.decision },
    },
  });
  return toRecord(updated);
}

export async function cancelLeaveRequest(
  db: Db,
  input: { actorId: string; requestId: string },
): Promise<LeaveRequestRecord> {
  const current = await db.leaveRequest.findUnique({
    where: { id: input.requestId },
  });
  if (!current) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (current.userId !== input.actorId) {
    throw new Error(LEAVE_ERRORS.NOT_OWNER);
  }
  if (current.status !== "PENDING") {
    throw new Error(LEAVE_ERRORS.NOT_PENDING);
  }
  const updated = await db.leaveRequest.update({
    where: { id: current.id },
    data: { status: "CANCELLED" },
    include: leaveInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      targetId: input.actorId,
      action: "LEAVE_CANCELLED",
      details: { requestId: current.id },
    },
  });
  return toRecord(updated);
}

export async function listWeeklyHolidayWorkingDateKeys(db: Db): Promise<string[]> {
  const calendar = await loadWorkingCalendar(db);
  return [...calendar.weeklyHolidayWorkingDates];
}

export async function listCompanyHolidayDateKeys(db: Db): Promise<string[]> {
  const calendar = await loadWorkingCalendar(db);
  return calendar.companyHolidays.map((holiday) => holiday.date);
}

export async function createCompanyHoliday(
  db: Db,
  input: { actorId: string; date: string; name: string },
): Promise<PublicHoliday> {
  const name = parseCompanyHolidayName(input.name);
  const date = parseDateKey(input.date);
  const dateStr = dateKey(date);
  const actor = await db.user.findFirst({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (actor.role !== "ADMIN") {
    throw new Error(HOLIDAY_ERRORS.NOT_ADMIN);
  }
  if (hasPublicHolidayOnDate(dateStr)) {
    throw new Error(HOLIDAY_ERRORS.PUBLIC_HOLIDAY);
  }
  if (isWeeklyHolidayDateKey(dateStr)) {
    throw new Error(HOLIDAY_ERRORS.WEEKLY_HOLIDAY);
  }
  const rostered = await db.rosterSlot.count({ where: { workDate: date } });
  if (rostered > 0) {
    throw new Error(HOLIDAY_ERRORS.ROSTERED);
  }
  const existing = await db.companyHoliday.findUnique({
    where: { date },
    select: { id: true },
  });
  if (existing) {
    throw new Error(HOLIDAY_ERRORS.DUPLICATE_DATE);
  }
  await db.companyHoliday.create({
    data: {
      date,
      name,
      createdById: actor.id,
    },
  });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "COMPANY_HOLIDAY_CREATED",
      details: { date: dateStr, name },
    },
  });
  return { date: dateStr, name, kind: "CH" };
}

export async function deleteCompanyHoliday(
  db: Db,
  input: { actorId: string; date: string },
): Promise<PublicHoliday> {
  const date = parseDateKey(input.date);
  const dateStr = dateKey(date);
  const actor = await db.user.findFirst({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (actor.role !== "ADMIN") {
    throw new Error(HOLIDAY_ERRORS.NOT_ADMIN);
  }
  const existing = await db.companyHoliday.findUnique({
    where: { date },
    select: { id: true, name: true },
  });
  if (!existing) {
    throw new Error(HOLIDAY_ERRORS.NOT_FOUND);
  }
  await db.companyHoliday.delete({ where: { id: existing.id } });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "COMPANY_HOLIDAY_DELETED",
      details: { date: dateStr, name: existing.name },
    },
  });
  return { date: dateStr, name: existing.name, kind: "CH" };
}

export type LeaveBalancePerson = {
  userId: string;
  name: string;
  employeeId: string;
  designation: string;
  buckets: LeaveBalanceBucket[];
};

export type LeaveBalancesBoard = {
  fiscalYearLabel: string;
  holidayYear: number;
  today: string;
  holidays: PublicHoliday[];
  rows: LeaveBalancePerson[];
};

export async function listLeaveBalances(
  db: Db,
  input: { now?: Date; viewerId?: string } = {},
): Promise<LeaveBalancesBoard> {
  const now = input.now ?? new Date();
  const today = calendarDateInTimeZone(now);
  const fy = fiscalYearContaining(today);
  const viewer = input.viewerId
    ? await db.user.findFirst({
        where: { id: input.viewerId },
        select: { id: true, role: true },
      })
    : null;
  const people = await db.user.findMany({
    where: {
      accountStatus: "ACTIVE",
      role: "CS_EXECUTIVE",
      ...(viewer?.role === "CS_EXECUTIVE" ? { id: viewer.id } : {}),
    },
    select: { id: true, name: true, employeeId: true, designation: true },
    orderBy: [{ name: "asc" }, { employeeId: "asc" }],
  });
  const approved = await db.leaveRequest.findMany({
    where: {
      status: "APPROVED",
      startDate: { lte: fy.end },
      endDate: { gte: fy.start },
      userId: { in: people.map((person) => person.id) },
    },
    select: {
      userId: true,
      leaveType: true,
      startDate: true,
      endDate: true,
    },
  });
  const usageByUser = new Map(
    people.map((person) => [person.id, emptyLeaveUsage()] as const),
  );
  const entitlementRows = await db.leaveEntitlement.findMany({
    where: { userId: { in: people.map((person) => person.id) } },
    select: { userId: true, leaveType: true, dayLimit: true },
  });
  const entitlementsByUser = new Map<string, Record<LeaveBalanceType, number>>();
  for (const person of people) {
    entitlementsByUser.set(
      person.id,
      entitlementsFromRows(
        entitlementRows.filter((row) => row.userId === person.id),
      ),
    );
  }
  const holidayYear = calendarYearInTimeZone(now);
  const yearStart = parseDateKey(`${holidayYear}-01-01`);
  const yearEnd = parseDateKey(`${holidayYear}-12-31`);
  const rangeStart = fy.start.getTime() < yearStart.getTime() ? fy.start : yearStart;
  const rangeEnd = fy.end.getTime() > yearEnd.getTime() ? fy.end : yearEnd;
  const calendar = await loadWorkingCalendar(db, rangeStart, rangeEnd);
  const companyHolidays: PublicHoliday[] = calendar.companyHolidays.map(
    (holiday) => ({
      date: holiday.date,
      name: holiday.name,
      kind: "CH",
    }),
  );
  for (const row of approved) {
    const usage = usageByUser.get(row.userId);
    if (!usage) {
      continue;
    }
    addLeaveUsage(
      usage,
      row.leaveType,
      countOverlappingDays(
        row.startDate,
        row.endDate,
        fy.start,
        fy.end,
        calendar.companyHolidayDates,
        calendar.weeklyHolidayWorkingDates,
      ),
    );
  }
  return {
    fiscalYearLabel: fy.label,
    holidayYear,
    today: todayDateKey(now),
    holidays: mergeYearHolidays(
      listHolidaysForYear(holidayYear),
      companyHolidays.filter((holiday) => holiday.date.startsWith(`${holidayYear}-`)),
    ),
    rows: people.map((person) => ({
      userId: person.id,
      name: person.name,
      employeeId: person.employeeId,
      designation: person.designation,
      buckets: toLeaveBalanceBuckets(
        usageByUser.get(person.id) ?? emptyLeaveUsage(),
        entitlementsByUser.get(person.id),
      ),
    })),
  };
}

export async function updateLeaveLimits(
  db: Db,
  input: {
    actorId: string;
    userId: string;
    limits: Record<LeaveBalanceType, number>;
  },
): Promise<void> {
  const actor = await db.user.findFirst({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (actor.role !== "ADMIN") {
    throw new Error(LEAVE_ERRORS.NOT_ADMIN);
  }
  const target = await db.user.findFirst({
    where: { id: input.userId },
    select: { id: true, role: true, accountStatus: true },
  });
  if (!target) {
    throw new Error(LEAVE_ERRORS.NOT_FOUND);
  }
  if (target.role !== "CS_EXECUTIVE" || target.accountStatus !== "ACTIVE") {
    throw new Error(LEAVE_ERRORS.NOT_EXECUTIVE_TARGET);
  }
  for (const leaveType of LEAVE_BALANCE_TYPES) {
    await db.leaveEntitlement.upsert({
      where: {
        userId_leaveType: { userId: target.id, leaveType },
      },
      create: {
        userId: target.id,
        leaveType,
        dayLimit: input.limits[leaveType],
      },
      update: { dayLimit: input.limits[leaveType] },
    });
  }
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: target.id,
      action: "LEAVE_LIMITS_UPDATED",
      details: { limits: input.limits },
    },
  });
}
