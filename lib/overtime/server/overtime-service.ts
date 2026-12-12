import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  isDateInRange,
  parseDateKey,
  weekBoundsContaining,
} from "../../hr/calendar";
import { listRosterablePeople, type RosterPerson } from "../../roster/server/roster-service";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import {
  OVERTIME_ERRORS,
  isOvertimeReviewDecision,
  type OvertimeSource,
  type OvertimeStatus,
} from "../domain/errors";
import { hoursToExtraMinutes, parseOvertimeNote } from "../domain/hours";
import { shiftWindow } from "../../attendance/domain/clock";

type Db = PrismaClient | Prisma.TransactionClient;

const OVERTIME_HISTORY_DAYS = 90;

const overtimeInclude = {
  user: {
    select: { id: true, name: true, employeeId: true },
  },
} satisfies Prisma.OvertimeEntryInclude;

export type OvertimeEntryRecord = {
  id: string;
  userId: string;
  workDate: string;
  extraMinutes: number;
  note: string | null;
  source: OvertimeSource;
  status: OvertimeStatus;
  createdById: string;
  reviewedById: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  user: { id: string; name: string; employeeId: string };
};

export type OvertimeAssignmentOption = {
  userId: string;
  workDate: string;
  shiftId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
};

export type OvertimeBoard = {
  people: RosterPerson[];
  assignments: OvertimeAssignmentOption[];
  entries: OvertimeEntryRecord[];
  pendingAuto: OvertimeEntryRecord[];
};

function toRecord(
  row: Prisma.OvertimeEntryGetPayload<{ include: typeof overtimeInclude }>,
): OvertimeEntryRecord {
  return {
    id: row.id,
    userId: row.userId,
    workDate: dateKey(row.workDate),
    extraMinutes: row.extraMinutes,
    note: row.note,
    source: row.source,
    status: row.status,
    createdById: row.createdById,
    reviewedById: row.reviewedById,
    reviewedAt: row.reviewedAt,
    reviewNote: row.reviewNote,
    user: row.user,
  };
}

async function requireAdmin(db: Db, actorId: string) {
  const actor = await db.user.findFirst({
    where: { id: actorId },
    select: { id: true, role: true },
  });
  if (!actor) {
    throw new Error(OVERTIME_ERRORS.NOT_FOUND);
  }
  if (actor.role !== "ADMIN") {
    throw new Error(OVERTIME_ERRORS.NOT_ADMIN);
  }
  return actor;
}

export async function listOvertimeBoard(
  db: Db,
  input: { now?: Date } = {},
): Promise<OvertimeBoard> {
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const bounds = weekBoundsContaining(today);
  const [people, rows, week] = await Promise.all([
    listRosterablePeople(db),
    db.overtimeEntry.findMany({
      where: { workDate: { gte: addUtcDays(bounds.weekStart, -OVERTIME_HISTORY_DAYS) } },
      include: overtimeInclude,
      orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
    }),
    db.rosterWeek.findUnique({
      where: { weekStart: bounds.weekStart },
      include: {
        slots: {
          include: {
            shift: {
              select: {
                id: true,
                name: true,
                startTime: true,
                endTime: true,
                sortOrder: true,
              },
            },
          },
          orderBy: [{ workDate: "asc" }, { shift: { startTime: "asc" } }],
        },
      },
    }),
  ]);
  const entries = rows.map(toRecord);
  return {
    people,
    assignments: (week?.slots ?? []).map((slot) => ({
      userId: slot.userId,
      workDate: dateKey(slot.workDate),
      shiftId: slot.shiftId,
      shiftName: slot.shift.name,
      startTime: slot.shift.startTime,
      endTime: slot.shift.endTime,
    })),
    entries,
    pendingAuto: entries.filter(
      (row) =>
        row.source === "AUTO" &&
        row.status === "PENDING" &&
        row.extraMinutes > 0,
    ),
  };
}

export async function assignOvertime(
  db: Db,
  input: {
    actorId: string;
    userId: string;
    workDate: string;
    shiftId: string;
    extraHours: number;
    note?: string;
    now?: Date;
  },
): Promise<OvertimeEntryRecord> {
  const actor = await requireAdmin(db, input.actorId);
  let workDate: Date;
  try {
    workDate = parseDateKey(input.workDate);
  } catch {
    throw new Error(OVERTIME_ERRORS.INVALID_DATE);
  }
  const extraMinutes = hoursToExtraMinutes(input.extraHours);
  const note = parseOvertimeNote(input.note);
  const person = await db.user.findFirst({
    where: { id: input.userId },
    select: { id: true, role: true, accountStatus: true },
  });
  if (!person) {
    throw new Error(OVERTIME_ERRORS.PERSON_NOT_FOUND);
  }
  if (person.role !== "CS_EXECUTIVE" || person.accountStatus !== "ACTIVE") {
    throw new Error(OVERTIME_ERRORS.NOT_EXECUTIVE_TARGET);
  }
  const today = calendarDateInTimeZone(input.now ?? new Date());
  const bounds = weekBoundsContaining(today);
  if (!isDateInRange(workDate, bounds.weekStart, bounds.weekEnd)) {
    throw new Error(OVERTIME_ERRORS.NOT_ROSTERED_THIS_WEEK);
  }
  const slot = await db.rosterSlot.findFirst({
    where: {
      userId: person.id,
      shiftId: input.shiftId.trim(),
      workDate,
      week: { weekStart: bounds.weekStart },
    },
    select: { id: true, shift: { select: { startTime: true, endTime: true } } },
  });
  if (!slot) {
    throw new Error(OVERTIME_ERRORS.NOT_ROSTERED_THIS_WEEK);
  }
  const window = shiftWindow(workDate, slot.shift.startTime, slot.shift.endTime);
  if (window.end.getTime() <= (input.now ?? new Date()).getTime()) {
    throw new Error(OVERTIME_ERRORS.SHIFT_ENDED);
  }
  const existing = await db.overtimeEntry.findUnique({
    where: {
      userId_workDate_source: {
        userId: person.id,
        workDate,
        source: "ASSIGNED",
      },
    },
    select: { id: true },
  });
  if (existing) {
    throw new Error(OVERTIME_ERRORS.DUPLICATE_ASSIGNED);
  }
  const row = await db.overtimeEntry.create({
    data: {
      userId: person.id,
      workDate,
      extraMinutes,
      note,
      source: "ASSIGNED",
      status: "APPROVED",
      createdById: actor.id,
      shiftId: input.shiftId.trim(),
    },
    include: overtimeInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: person.id,
      action: "OVERTIME_ASSIGNED",
      details: {
        userId: person.id,
        workDate: dateKey(workDate),
        shiftId: input.shiftId.trim(),
        extraMinutes,
      },
    },
  });
  return toRecord(row);
}

export async function reviewOvertime(
  db: Db,
  input: {
    actorId: string;
    entryId: string;
    decision: string;
    reviewNote?: string;
  },
): Promise<OvertimeEntryRecord> {
  const actor = await requireAdmin(db, input.actorId);
  if (!isOvertimeReviewDecision(input.decision)) {
    throw new Error(OVERTIME_ERRORS.NOT_PENDING_AUTO);
  }
  const entry = await db.overtimeEntry.findUnique({
    where: { id: input.entryId },
  });
  if (!entry) {
    throw new Error(OVERTIME_ERRORS.NOT_FOUND);
  }
  if (entry.source !== "AUTO" || entry.status !== "PENDING") {
    throw new Error(OVERTIME_ERRORS.NOT_PENDING_AUTO);
  }
  const reviewNote =
    input.decision === "REJECTED" ? parseOvertimeNote(input.reviewNote) : null;
  const row = await db.overtimeEntry.update({
    where: { id: entry.id },
    data: {
      status: input.decision,
      reviewedById: actor.id,
      reviewedAt: new Date(),
      reviewNote,
    },
    include: overtimeInclude,
  });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: entry.userId,
      action:
        input.decision === "APPROVED"
          ? "OVERTIME_APPROVED"
          : "OVERTIME_REJECTED",
      details: { entryId: entry.id, decision: input.decision },
    },
  });
  return toRecord(row);
}
