import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { addUtcDays, calendarDateInTimeZone, dateKey } from "../../hr/calendar";
import { shiftWindow, type ShiftWindow } from "../domain/clock";
import { ATTENDANCE_ERRORS } from "../domain/errors";
import {
  AUTO_SIGN_OFF_RELEASE_REASON,
  assignedOvertimeEndsAt,
  isAutoSignOffDue,
  isOvertimeRunActive,
  type OvertimeRunSnapshot,
} from "../domain/shift-boundary";
import {
  closeOpenIntervals,
  getOpenAvailability,
  openOnlineOnClockIn,
} from "../../availability/server/availability-service";
import { elapsedToExtraMinutes } from "../../overtime/domain/hours";
import { revokeAllAuthSessions } from "../../auth/sessions";
import { releaseAssignedWorkForAutoSignOff } from "../../tickets/server/assignment-service";

type Db = PrismaClient | Prisma.TransactionClient;

type OpenAttendance = {
  id: string;
  userId: string;
  workDate: Date;
  clockInAt: Date | null;
  signOffAt: Date | null;
};

type SlotContext = {
  shiftId: string;
  shiftName: string;
  window: ShiftWindow;
};

function toRunSnapshot(row: {
  source: "ASSIGNED" | "AUTO";
  startedAt: Date | null;
  endedAt: Date | null;
  extraMinutes: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
}): OvertimeRunSnapshot | null {
  if (row.status === "REJECTED") {
    return null;
  }
  return {
    source: row.source,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    extraMinutes: row.extraMinutes,
  };
}

async function findOpenAttendance(
  db: Db,
  userId: string,
): Promise<OpenAttendance | null> {
  return db.attendanceDay.findFirst({
    where: { userId, clockInAt: { not: null }, signOffAt: null },
    orderBy: { workDate: "desc" },
  });
}

async function loadSlotContext(
  db: Db,
  userId: string,
  workDate: Date,
): Promise<SlotContext | null> {
  const slot = await db.rosterSlot.findFirst({
    where: { userId, workDate },
    select: {
      shiftId: true,
      shift: { select: { name: true, startTime: true, endTime: true } },
    },
  });
  if (!slot) {
    return null;
  }
  return {
    shiftId: slot.shiftId,
    shiftName: slot.shift.name,
    window: shiftWindow(workDate, slot.shift.startTime, slot.shift.endTime),
  };
}

async function loadOvertimeRows(db: Db, userId: string, workDate: Date) {
  return db.overtimeEntry.findMany({
    where: { userId, workDate },
  });
}

function pickRun(
  rows: Array<{
    source: "ASSIGNED" | "AUTO";
    startedAt: Date | null;
    endedAt: Date | null;
    extraMinutes: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
  }>,
): OvertimeRunSnapshot | null {
  const assigned = rows.find((row) => row.source === "ASSIGNED");
  if (assigned) {
    return toRunSnapshot(assigned);
  }
  const auto = rows.find((row) => row.source === "AUTO");
  return auto ? toRunSnapshot(auto) : null;
}

async function coveringShift(
  db: Db,
  userId: string,
  now: Date,
): Promise<SlotContext | null> {
  const today = calendarDateInTimeZone(now);
  const slots = await db.rosterSlot.findMany({
    where: { userId, workDate: { gte: addUtcDays(today, -1), lte: today } },
    select: {
      workDate: true,
      shiftId: true,
      shift: { select: { name: true, startTime: true, endTime: true } },
    },
  });
  for (const slot of slots) {
    const window = shiftWindow(
      slot.workDate,
      slot.shift.startTime,
      slot.shift.endTime,
    );
    if (now.getTime() >= window.start.getTime() && now.getTime() < window.end.getTime()) {
      return {
        shiftId: slot.shiftId,
        shiftName: slot.shift.name,
        window,
      };
    }
  }
  return null;
}

async function endOvertimeRow(
  db: Db,
  row: {
    id: string;
    source: "ASSIGNED" | "AUTO";
    startedAt: Date | null;
    extraMinutes: number;
  },
  endedAt: Date,
): Promise<void> {
  if (!row.startedAt) {
    await db.overtimeEntry.update({
      where: { id: row.id },
      data: { endedAt },
    });
    return;
  }
  const extraMinutes =
    row.source === "AUTO"
      ? elapsedToExtraMinutes(endedAt.getTime() - row.startedAt.getTime())
      : row.extraMinutes;
  await db.overtimeEntry.update({
    where: { id: row.id },
    data: { endedAt, extraMinutes },
  });
}

async function autoSignOffUser(
  prisma: PrismaClient,
  open: OpenAttendance,
  now: Date,
): Promise<void> {
  const rows = await loadOvertimeRows(prisma, open.userId, open.workDate);
  const claimed = await prisma.$transaction(async (transaction) => {
    const signed = await transaction.attendanceDay.updateMany({
      where: { id: open.id, signOffAt: null },
      data: { signOffAt: now, updatedById: open.userId },
    });
    if (signed.count === 0) {
      return false;
    }
    await closeOpenIntervals(transaction, open.userId, now);
    for (const row of rows) {
      if (row.startedAt && !row.endedAt) {
        await endOvertimeRow(transaction, row, now);
      }
    }
    await transaction.auditLog.create({
      data: {
        actorId: open.userId,
        targetId: open.userId,
        action: "ATTENDANCE_SIGN_OFF",
        details: {
          workDate: dateKey(open.workDate),
          cause: "AUTO_SIGN_OFF",
          reason: AUTO_SIGN_OFF_RELEASE_REASON,
        },
      },
    });
    return true;
  });
  if (!claimed) {
    return;
  }
  await revokeAllAuthSessions(prisma, open.userId, now);
  await releaseAssignedWorkForAutoSignOff(prisma, {
    userId: open.userId,
    now,
  });
}

async function ensureOnline(
  db: PrismaClient,
  input: { userId: string; workDate: Date; now: Date },
): Promise<void> {
  const open = await getOpenAvailability(db, input.userId);
  if (open) {
    return;
  }
  await openOnlineOnClockIn(db, input);
}

async function reconcileUser(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<void> {
  const open = await findOpenAttendance(prisma, userId);
  if (!open) {
    return;
  }
  const slot = await loadSlotContext(prisma, userId, open.workDate);
  if (!slot) {
    await autoSignOffUser(prisma, open, now);
    return;
  }
  const covering = await coveringShift(prisma, userId, now);
  const nextShiftStarted =
    covering !== null &&
    (covering.shiftId !== slot.shiftId ||
      covering.window.start.getTime() !== slot.window.start.getTime());
  if (nextShiftStarted) {
    await autoSignOffUser(prisma, open, now);
    return;
  }
  if (now.getTime() < slot.window.end.getTime()) {
    return;
  }

  const rows = await loadOvertimeRows(prisma, userId, open.workDate);
  const assigned = rows.find(
    (row) => row.source === "ASSIGNED" && row.status !== "REJECTED",
  );
  const auto = rows.find(
    (row) => row.source === "AUTO" && row.status !== "REJECTED",
  );

  if (assigned && !assigned.startedAt) {
    await prisma.overtimeEntry.update({
      where: { id: assigned.id },
      data: { startedAt: slot.window.end },
    });
    await ensureOnline(prisma, {
      userId,
      workDate: open.workDate,
      now,
    });
    return;
  }

  if (assigned?.startedAt && !assigned.endedAt) {
    const endsAt = assignedOvertimeEndsAt(assigned.startedAt, assigned.extraMinutes);
    if (now.getTime() < endsAt.getTime()) {
      await ensureOnline(prisma, {
        userId,
        workDate: open.workDate,
        now,
      });
      return;
    }
    await endOvertimeRow(prisma, assigned, endsAt);
    await closeOpenIntervals(prisma, userId, endsAt);
  }

  if (auto?.startedAt && !auto.endedAt) {
    await ensureOnline(prisma, {
      userId,
      workDate: open.workDate,
      now,
    });
    return;
  }

  await closeOpenIntervals(prisma, userId, now);

  const fresh = await loadOvertimeRows(prisma, userId, open.workDate);
  if (
    isAutoSignOffDue({
      shiftEnd: slot.window.end,
      overtime: pickRun(fresh),
      now,
    })
  ) {
    await autoSignOffUser(prisma, open, now);
  }
}

export async function reconcileShiftBoundaries(
  prisma: PrismaClient,
  now: Date = new Date(),
  scope: { userId?: string } = {},
): Promise<void> {
  const openRows = await prisma.attendanceDay.findMany({
    where: {
      clockInAt: { not: null },
      signOffAt: null,
      ...(scope.userId ? { userId: scope.userId } : {}),
    },
    select: { userId: true },
  });
  const userIds = [...new Set(openRows.map((row) => row.userId))];
  for (const userId of userIds) {
    await reconcileUser(prisma, userId, now);
  }
}

export async function startOvertime(
  prisma: PrismaClient,
  input: { actorId: string; now?: Date },
): Promise<void> {
  const now = input.now ?? new Date();
  await reconcileShiftBoundaries(prisma, now);
  const actor = await prisma.user.findUnique({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor || actor.role !== "CS_EXECUTIVE") {
    throw new Error(ATTENDANCE_ERRORS.NOT_EXECUTIVE);
  }
  const open = await findOpenAttendance(prisma, actor.id);
  if (!open?.clockInAt) {
    throw new Error(ATTENDANCE_ERRORS.NOT_CLOCKED_IN);
  }
  if (open.signOffAt) {
    throw new Error(ATTENDANCE_ERRORS.ALREADY_SIGNED_OFF);
  }
  const slot = await loadSlotContext(prisma, actor.id, open.workDate);
  if (!slot) {
    throw new Error(ATTENDANCE_ERRORS.NOT_ROSTERED);
  }
  if (now.getTime() < slot.window.end.getTime()) {
    throw new Error(ATTENDANCE_ERRORS.START_OVERTIME_IN_SHIFT);
  }
  const rows = await loadOvertimeRows(prisma, actor.id, open.workDate);
  if (rows.some((row) => row.source === "ASSIGNED" && row.status !== "REJECTED")) {
    throw new Error(ATTENDANCE_ERRORS.START_OVERTIME_ASSIGNED);
  }
  if (rows.some((row) => row.source === "AUTO")) {
    throw new Error(ATTENDANCE_ERRORS.START_OVERTIME_EXISTS);
  }
  await prisma.overtimeEntry.create({
    data: {
      userId: actor.id,
      workDate: open.workDate,
      shiftId: slot.shiftId,
      extraMinutes: 0,
      source: "AUTO",
      status: "PENDING",
      startedAt: now,
      createdById: actor.id,
    },
  });
  await openOnlineOnClockIn(prisma, {
    userId: actor.id,
    workDate: open.workDate,
    now,
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      targetId: actor.id,
      action: "OVERTIME_STARTED",
      details: { workDate: dateKey(open.workDate), shiftId: slot.shiftId },
    },
  });
}

export async function endOpenOvertimeRun(
  db: Db,
  input: { userId: string; workDate: Date; now: Date },
): Promise<void> {
  const rows = await loadOvertimeRows(db, input.userId, input.workDate);
  for (const row of rows) {
    if (row.startedAt && !row.endedAt) {
      await endOvertimeRow(db, row, input.now);
    }
  }
}

export async function loadOpenShiftBoundary(
  db: Db,
  userId: string,
  now: Date,
): Promise<{
  open: OpenAttendance | null;
  slot: SlotContext | null;
  overtimeRunning: boolean;
  overtimeNotice: "none" | "started" | "ended";
  shiftEnded: boolean;
}> {
  const open = await findOpenAttendance(db, userId);
  if (!open) {
    return {
      open: null,
      slot: null,
      overtimeRunning: false,
      overtimeNotice: "none",
      shiftEnded: false,
    };
  }
  const slot = await loadSlotContext(db, userId, open.workDate);
  const rows = await loadOvertimeRows(db, userId, open.workDate);
  const run = pickRun(rows);
  const overtimeRunning = isOvertimeRunActive(run, now);
  const shiftEnded = slot ? now.getTime() >= slot.window.end.getTime() : true;
  const started = rows.some((row) => row.startedAt);
  let overtimeNotice: "none" | "started" | "ended" = "none";
  if (shiftEnded && overtimeRunning) {
    overtimeNotice = "started";
  } else if (shiftEnded && started && !overtimeRunning) {
    overtimeNotice = "ended";
  }
  return { open, slot, overtimeRunning, overtimeNotice, shiftEnded };
}
