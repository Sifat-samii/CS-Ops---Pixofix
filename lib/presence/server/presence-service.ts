import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  isDateInRange,
} from "../../hr/calendar";
import { loadWorkingCalendar } from "../../hr/working-calendar";
import { isOvertimeRunActive } from "../../attendance/domain/shift-boundary";
import {
  assignedShiftCoversNow,
  resolveAdminPresenceIndicator,
  resolvePresenceIndicator,
  type PresenceIndicator,
} from "../domain/indicator";

type Db = PrismaClient | Prisma.TransactionClient;

export async function listUserIdsWithRunningAssignedShift(
  db: Db,
  userIds: readonly string[],
  now: Date = new Date(),
): Promise<Set<string>> {
  if (userIds.length === 0) {
    return new Set();
  }
  const today = calendarDateInTimeZone(now);
  const yesterday = addUtcDays(today, -1);
  const [slots, calendar] = await Promise.all([
    db.rosterSlot.findMany({
      where: {
        userId: { in: [...userIds] },
        workDate: { gte: yesterday, lte: today },
      },
      select: {
        userId: true,
        workDate: true,
        shift: { select: { startTime: true, endTime: true } },
      },
    }),
    loadWorkingCalendar(db, yesterday, today),
  ]);
  const running = new Set<string>();
  for (const slot of slots) {
    if (
      assignedShiftCoversNow(
        [
          {
            workDate: slot.workDate,
            startTime: slot.shift.startTime,
            endTime: slot.shift.endTime,
            closed: calendar.isClosed(slot.workDate),
          },
        ],
        now,
      )
    ) {
      running.add(slot.userId);
    }
  }
  return running;
}

export async function listUserIdsWithRunningOvertime(
  db: Db,
  userIds: readonly string[],
  now: Date = new Date(),
): Promise<Set<string>> {
  if (userIds.length === 0) {
    return new Set();
  }
  const rows = await db.overtimeEntry.findMany({
    where: {
      userId: { in: [...userIds] },
      startedAt: { not: null },
      endedAt: null,
      status: { not: "REJECTED" },
    },
    select: {
      userId: true,
      source: true,
      startedAt: true,
      endedAt: true,
      extraMinutes: true,
    },
  });
  const running = new Set<string>();
  for (const row of rows) {
    if (
      isOvertimeRunActive(
        {
          source: row.source,
          startedAt: row.startedAt,
          endedAt: row.endedAt,
          extraMinutes: row.extraMinutes,
        },
        now,
      )
    ) {
      running.add(row.userId);
    }
  }
  return running;
}

export async function listPresenceStatuses(
  db: Db,
  now: Date = new Date(),
): Promise<Record<string, PresenceIndicator>> {
  const today = calendarDateInTimeZone(now);
  const yesterday = addUtcDays(today, -1);
  const [executives, admins] = await Promise.all([
    db.user.findMany({
      where: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
      select: { id: true },
    }),
    db.user.findMany({
      where: { role: "ADMIN", accountStatus: "ACTIVE" },
      select: { id: true },
    }),
  ]);
  const userIds = executives.map((row) => row.id);
  const statuses: Record<string, PresenceIndicator> = {};

  if (userIds.length > 0) {
    const [openRows, slots, leaves, attendanceRows, calendar, activeSessions, overtimeRows] = await Promise.all([
      db.availabilityInterval.findMany({
        where: { endedAt: null, userId: { in: userIds } },
        select: { userId: true, status: true, startedAt: true },
      }),
      db.rosterSlot.findMany({
        where: {
          userId: { in: userIds },
          workDate: { gte: yesterday, lte: today },
        },
        select: {
          userId: true,
          workDate: true,
          shift: { select: { startTime: true, endTime: true } },
        },
      }),
      db.leaveRequest.findMany({
        where: {
          userId: { in: userIds },
          status: "APPROVED",
          startDate: { lte: today },
          endDate: { gte: yesterday },
        },
        select: { userId: true, startDate: true, endDate: true },
      }),
      db.attendanceDay.findMany({
        where: {
          userId: { in: userIds },
          workDate: { gte: yesterday, lte: today },
        },
        select: { userId: true, workDate: true, clockInAt: true, signOffAt: true },
      }),
      loadWorkingCalendar(db, yesterday, today),
      db.userSession.findMany({
        where: {
          userId: { in: userIds },
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: { userId: true },
      }),
      db.overtimeEntry.findMany({
        where: {
          userId: { in: userIds },
          startedAt: { not: null },
          endedAt: null,
          status: { not: "REJECTED" },
        },
        select: {
          userId: true,
          source: true,
          startedAt: true,
          endedAt: true,
          extraMinutes: true,
        },
      }),
    ]);

    const openByUser = new Map<string, (typeof openRows)[number]["status"]>();
    const openSorted = [...openRows].sort(
      (left, right) => right.startedAt.getTime() - left.startedAt.getTime(),
    );
    for (const row of openSorted) {
      if (!openByUser.has(row.userId)) {
        openByUser.set(row.userId, row.status);
      }
    }
    const slotsByUser = new Map<string, typeof slots>();
    for (const slot of slots) {
      const list = slotsByUser.get(slot.userId) ?? [];
      list.push(slot);
      slotsByUser.set(slot.userId, list);
    }
    const leavesByUser = new Map<string, typeof leaves>();
    for (const leave of leaves) {
      const list = leavesByUser.get(leave.userId) ?? [];
      list.push(leave);
      leavesByUser.set(leave.userId, list);
    }
    const signedOffKeys = new Set(
      attendanceRows
        .filter((row) => row.signOffAt)
        .map((row) => `${row.userId}:${dateKey(row.workDate)}`),
    );
    const clockedInKeys = new Set(
      attendanceRows
        .filter((row) => row.clockInAt && !row.signOffAt)
        .map((row) => `${row.userId}:${dateKey(row.workDate)}`),
    );
    const onlineExecutives = new Set(activeSessions.map((row) => row.userId));
    const overtimeRunningUsers = new Set<string>();
    for (const row of overtimeRows) {
      if (
        isOvertimeRunActive(
          {
            source: row.source,
            startedAt: row.startedAt,
            endedAt: row.endedAt,
            extraMinutes: row.extraMinutes,
          },
          now,
        )
      ) {
        overtimeRunningUsers.add(row.userId);
      }
    }

    for (const userId of userIds) {
      const mapped = (slotsByUser.get(userId) ?? []).map((slot) => ({
        workDate: slot.workDate,
        startTime: slot.shift.startTime,
        endTime: slot.shift.endTime,
        closed: calendar.isClosed(slot.workDate),
      }));
      const runningSlot = mapped.find((slot) =>
        assignedShiftCoversNow([slot], now),
      );
      const onApprovedLeave = runningSlot
        ? (leavesByUser.get(userId) ?? []).some((leave) =>
            isDateInRange(runningSlot.workDate, leave.startDate, leave.endDate),
          )
        : false;
      const status = resolvePresenceIndicator({
        openAvailability: openByUser.get(userId) ?? null,
        assignedShiftRunning: Boolean(runningSlot),
        onApprovedLeave,
        signedOff: runningSlot
          ? signedOffKeys.has(`${userId}:${dateKey(runningSlot.workDate)}`)
          : false,
        hasActiveSession: onlineExecutives.has(userId),
        clockedIn: runningSlot
          ? clockedInKeys.has(`${userId}:${dateKey(runningSlot.workDate)}`)
          : false,
        overtimeRunning: overtimeRunningUsers.has(userId),
      });
      if (status) {
        statuses[userId] = status;
      }
    }
  }

  if (admins.length > 0) {
    const adminIds = admins.map((row) => row.id);
    const activeSessions = await db.userSession.findMany({
      where: {
        userId: { in: adminIds },
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: { userId: true },
    });
    const onlineAdmins = new Set(activeSessions.map((row) => row.userId));
    for (const adminId of adminIds) {
      const status = resolveAdminPresenceIndicator(onlineAdmins.has(adminId));
      if (status) {
        statuses[adminId] = status;
      }
    }
  }

  return statuses;
}
