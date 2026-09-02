import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { dateKey } from "../../hr/calendar";
import type { AvailabilityStatus } from "../domain/status";
import { AVAILABILITY_ERRORS } from "../domain/errors";
import { drainQueue } from "../../tickets/server/assignment-service";
import {
  listUserIdsWithRunningAssignedShift,
  listUserIdsWithRunningOvertime,
} from "../../presence/server/presence-service";

type Db = PrismaClient | Prisma.TransactionClient;

export type OpenAvailability = {
  userId: string;
  status: AvailabilityStatus;
  startedAt: Date;
  workDate: Date;
};

export async function getOpenAvailability(
  db: Db,
  userId: string,
): Promise<OpenAvailability | null> {
  const row = await db.availabilityInterval.findFirst({
    where: { userId, endedAt: null },
    orderBy: { startedAt: "desc" },
  });
  if (!row) {
    return null;
  }
  return {
    userId: row.userId,
    status: row.status,
    startedAt: row.startedAt,
    workDate: row.workDate,
  };
}

export async function openOnlineOnClockIn(
  db: Db,
  input: { userId: string; workDate: Date; now: Date },
): Promise<void> {
  await closeOpenIntervals(db, input.userId, input.now);
  await db.availabilityInterval.create({
    data: {
      userId: input.userId,
      workDate: input.workDate,
      status: "ONLINE",
      startedAt: input.now,
    },
  });
}

export async function closeOpenIntervals(
  db: Db,
  userId: string,
  now: Date,
): Promise<void> {
  await db.availabilityInterval.updateMany({
    where: { userId, endedAt: null },
    data: { endedAt: now },
  });
}

export async function setAvailability(
  prisma: PrismaClient,
  input: { actorId: string; status: AvailabilityStatus; now?: Date },
): Promise<OpenAvailability> {
  const now = input.now ?? new Date();
  const actor = await prisma.user.findUnique({
    where: { id: input.actorId },
    select: { id: true, role: true },
  });
  if (!actor || actor.role !== "CS_EXECUTIVE") {
    throw new Error(AVAILABILITY_ERRORS.NOT_EXECUTIVE);
  }
  const attendance = await prisma.attendanceDay.findFirst({
    where: { userId: actor.id, clockInAt: { not: null } },
    orderBy: { workDate: "desc" },
  });
  if (!attendance?.clockInAt) {
    throw new Error(AVAILABILITY_ERRORS.NOT_CLOCKED_IN);
  }
  if (attendance.signOffAt) {
    throw new Error(AVAILABILITY_ERRORS.ALREADY_SIGNED_OFF);
  }
  const [onShift, onOvertime] = await Promise.all([
    listUserIdsWithRunningAssignedShift(prisma, [actor.id], now),
    listUserIdsWithRunningOvertime(prisma, [actor.id], now),
  ]);
  if (!onShift.has(actor.id) && !onOvertime.has(actor.id)) {
    throw new Error(AVAILABILITY_ERRORS.OUTSIDE_SHIFT);
  }
  const current = await getOpenAvailability(prisma, actor.id);
  if (current?.status === input.status) {
    return current;
  }
  await prisma.$transaction(async (transaction) => {
    await closeOpenIntervals(transaction, actor.id, now);
    await transaction.availabilityInterval.create({
      data: {
        userId: actor.id,
        workDate: attendance.workDate,
        status: input.status,
        startedAt: now,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        targetId: actor.id,
        action: "AVAILABILITY_CHANGED",
        details: { status: input.status, workDate: dateKey(attendance.workDate) },
      },
    });
  });
  if (input.status === "ONLINE") {
    await drainQueue(prisma, { now });
  }
  const opened = await getOpenAvailability(prisma, actor.id);
  if (!opened) {
    throw new Error(AVAILABILITY_ERRORS.NOT_CLOCKED_IN);
  }
  return opened;
}

export async function listPresentExecutives(db: Db) {
  const open = await db.availabilityInterval.findMany({
    where: { endedAt: null },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          employeeId: true,
          role: true,
          accountStatus: true,
        },
      },
    },
    orderBy: { startedAt: "asc" },
  });
  return open
    .filter(
      (row) =>
        row.user.role === "CS_EXECUTIVE" && row.user.accountStatus === "ACTIVE",
    )
    .sort((left, right) => left.user.name.localeCompare(right.user.name));
}
