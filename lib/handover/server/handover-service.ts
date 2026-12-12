import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import type { AppRole } from "../../auth/authorization";
import { AuthorizationError } from "../../auth/guards";
import { addUtcDays, calendarDateInTimeZone, dateKey } from "../../hr/calendar";
import { notifyUser } from "../../notifications/server/notification-service";
import {
  handoverAcceptedKey,
  handoverDeclinedKey,
  handoverReceivedKey,
} from "../../notifications/domain/dedupe-keys";
import {
  liveShiftWindows,
  type LiveShiftWindow,
} from "../../roster/domain/shift-clock";
import { CLIENT_SUPPORT_WORKSTREAM } from "../../tickets/domain/workstream";
import { isOpenAssignedWork } from "../domain/open-work";
import { HANDOVER_ERRORS } from "../domain/errors";

type Db = PrismaClient | Prisma.TransactionClient;
type HandoverActor = { id: string; role: AppRole };

export type HandoverRecipient = {
  id: string;
  name: string;
  employeeId: string;
  present: boolean;
  shiftId: string | null;
  shiftName: string | null;
  workDate: Date | null;
};

type ShiftContext = {
  shiftId: string;
  workDate: Date;
};

export async function listHandoverRecipients(
  prisma: PrismaClient,
  input: { now?: Date; excludeUserId: string },
): Promise<HandoverRecipient[]> {
  const now = input.now ?? new Date();
  const executives = await prisma.user.findMany({
    where: {
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      id: { not: input.excludeUserId },
    },
    select: {
      id: true,
      name: true,
      employeeId: true,
      availabilityIntervals: {
        where: { endedAt: null },
        select: { id: true },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  });
  if (executives.length === 0) return [];

  const shifts = await prisma.shift.findMany({
    where: { active: true },
    select: { id: true, startTime: true, endTime: true },
  });
  const live = liveShiftWindows(shifts, now);
  const today = calendarDateInTimeZone(now);
  const slots = await prisma.rosterSlot.findMany({
    where: {
      userId: { in: executives.map((executive) => executive.id) },
      workDate: {
        gte: addUtcDays(today, -1),
        lte: today,
      },
      week: { status: "PUBLISHED" },
    },
    select: {
      userId: true,
      shiftId: true,
      workDate: true,
      shift: { select: { name: true } },
    },
  });
  const currentKeys = windowKeys(live.current);
  const nextKeys = windowKeys(live.next);
  const previousKeys = windowKeys(live.previous);
  const shiftByUserId = new Map<
    string,
    { shiftId: string; shiftName: string; workDate: Date; rank: number }
  >();
  for (const slot of slots) {
    const key = `${slot.shiftId}:${dateKey(slot.workDate)}`;
    const rank = currentKeys.has(key)
      ? 0
      : nextKeys.has(key)
        ? 1
        : previousKeys.has(key)
          ? 2
          : 3;
    const existing = shiftByUserId.get(slot.userId);
    if (existing && existing.rank <= rank) {
      continue;
    }
    shiftByUserId.set(slot.userId, {
      shiftId: slot.shiftId,
      shiftName: slot.shift.name,
      workDate: slot.workDate,
      rank,
    });
  }

  return executives
    .map((executive) => {
      const rostered = shiftByUserId.get(executive.id);
      return {
        id: executive.id,
        name: executive.name,
        employeeId: executive.employeeId,
        present: executive.availabilityIntervals.length > 0,
        shiftId: rostered?.shiftId ?? null,
        shiftName: rostered?.shiftName ?? null,
        workDate: rostered?.workDate ?? null,
      };
    })
    .sort((left, right) => {
      const leftRank = shiftByUserId.get(left.id)?.rank ?? 4;
      const rightRank = shiftByUserId.get(right.id)?.rank ?? 4;
      return leftRank - rightRank || left.name.localeCompare(right.name);
    });
}

export async function listHandoverEligibleTickets(
  prisma: PrismaClient,
  userId: string,
) {
  const tickets = await prisma.ticket.findMany({
    where: {
      actionable: true,
      workstream: CLIENT_SUPPORT_WORKSTREAM,
      status: { not: "CLOSED" },
      assignment: { assigneeId: userId },
      handoverItems: { none: { handover: { status: "PENDING" } } },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
  });
  return tickets.filter(isOpenAssignedWork);
}

const handoverListInclude = {
  fromUser: { select: { id: true, name: true, employeeId: true } },
  toUser: { select: { id: true, name: true, employeeId: true } },
  shift: { select: { name: true } },
  items: {
    include: {
      ticket: {
        select: {
          id: true,
          number: true,
          subject: true,
          status: true,
          priority: true,
          clientDueAt: true,
        },
      },
    },
  },
} satisfies Prisma.TicketHandoverInclude;

export async function listHandoversForWorkspace(
  prisma: PrismaClient,
  input: { actor: HandoverActor; now?: Date },
) {
  const where: Prisma.TicketHandoverWhereInput =
    input.actor.role === "ADMIN"
      ? {
          workDate: calendarDateInTimeZone(input.now ?? new Date()),
          status: { in: ["PENDING", "ACCEPTED", "DECLINED"] },
        }
      : {
          OR: [
            { fromUserId: input.actor.id },
            { toUserId: input.actor.id },
          ],
        };

  return prisma.ticketHandover.findMany({
    where,
    include: handoverListInclude,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export type AutoSignOffReturn = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  subject: string;
  releasedByName: string;
  createdAt: Date;
};

export async function listTodayAutoSignOffReturns(
  prisma: PrismaClient,
  input: { now?: Date } = {},
): Promise<AutoSignOffReturn[]> {
  const now = input.now ?? new Date();
  const dayStart = new Date(
    `${dateKey(calendarDateInTimeZone(now))}T00:00:00+06:00`,
  );
  const rows = await prisma.ticketRelease.findMany({
    where: { cause: "AUTO_SIGN_OFF", createdAt: { gte: dayStart } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      ticketId: true,
      createdAt: true,
      releasedBy: { select: { name: true } },
      ticket: { select: { number: true, subject: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticketId,
    ticketNumber: row.ticket.number,
    subject: row.ticket.subject,
    releasedByName: row.releasedBy.name,
    createdAt: row.createdAt,
  }));
}

export function blocksSignOff(input: {
  openAssignedCount: number;
  pendingHandoverCount: number;
}): boolean {
  return input.openAssignedCount > 0 || input.pendingHandoverCount > 0;
}

export async function createHandover(
  prisma: PrismaClient,
  input: {
    actor: HandoverActor;
    toUserId: string;
    ticketIds: string[];
    summary: string;
    now?: Date;
  },
) {
  if (input.actor.role !== "CS_EXECUTIVE") {
    throw new AuthorizationError("FORBIDDEN");
  }
  const ticketIds = [...new Set(input.ticketIds.filter(Boolean))];
  if (ticketIds.length === 0) throw new Error(HANDOVER_ERRORS.EMPTY);
  const summary = input.summary.trim();
  if (!summary) throw new Error(HANDOVER_ERRORS.SUMMARY);
  if (input.toUserId === input.actor.id) {
    throw new Error(HANDOVER_ERRORS.SELF);
  }

  const now = input.now ?? new Date();
  const recipients = await listHandoverRecipients(prisma, {
    now,
    excludeUserId: input.actor.id,
  });
  const recipient = recipients.find((person) => person.id === input.toUserId);
  if (!recipient) throw new Error(HANDOVER_ERRORS.NOT_INCOMING);
  const context = await handoverShiftContext(prisma, now, recipient);
  if (!context) throw new Error(HANDOVER_ERRORS.NO_RECIPIENT);

  return prisma.$transaction(async (transaction) => {
    const tickets = await transaction.ticket.findMany({
      where: { id: { in: ticketIds } },
      include: {
        assignment: true,
        handoverItems: {
          where: { handover: { status: "PENDING" } },
          select: { id: true },
        },
      },
    });
    if (
      tickets.length !== ticketIds.length ||
      tickets.some(
        (ticket) => ticket.assignment?.assigneeId !== input.actor.id,
      )
    ) {
      throw new Error(HANDOVER_ERRORS.NOT_OWNER);
    }
    if (tickets.some((ticket) => !isOpenAssignedWork(ticket))) {
      throw new Error(HANDOVER_ERRORS.NOT_OPEN);
    }
    if (tickets.some((ticket) => ticket.handoverItems.length > 0)) {
      throw new Error(HANDOVER_ERRORS.PENDING_EXISTS);
    }

    const handover = await transaction.ticketHandover.create({
      data: {
        fromUserId: input.actor.id,
        toUserId: input.toUserId,
        shiftId: context.shiftId,
        workDate: context.workDate,
        summary,
        items: { create: ticketIds.map((ticketId) => ({ ticketId })) },
      },
      include: { items: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.toUserId,
        action: "HANDOVER_CREATED",
        details: { handoverId: handover.id, ticketIds },
      },
    });
    await notifyUser(transaction, {
      userId: input.toUserId,
      ticketId: ticketIds[0],
      title: "Handover waiting for acknowledgment",
        type: "HANDOVER",
      body: `${ticketIds.length} ticket${ticketIds.length === 1 ? "" : "s"} need your review.`,
      dedupeKey: handoverReceivedKey(handover.id),
    });
    return handover;
  });
}

export async function acceptHandover(
  prisma: PrismaClient,
  input: { actor: HandoverActor; handoverId: string },
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const handover = await transaction.ticketHandover.findUniqueOrThrow({
      where: { id: input.handoverId },
      include: { items: true },
    });
    if (handover.toUserId !== input.actor.id) {
      throw new Error(HANDOVER_ERRORS.NOT_RECIPIENT);
    }
    if (handover.status !== "PENDING") {
      throw new Error(HANDOVER_ERRORS.NOT_PENDING);
    }

    for (const item of handover.items) {
      const updated = await transaction.ticketAssignment.updateMany({
        where: {
          ticketId: item.ticketId,
          assigneeId: handover.fromUserId,
        },
        data: {
          assigneeId: handover.toUserId,
          source: "HANDOVER",
          assignedAt: new Date(),
        },
      });
      if (updated.count !== 1) {
        throw new Error(HANDOVER_ERRORS.NOT_OWNER);
      }
      await transaction.auditLog.create({
        data: {
          actorId: input.actor.id,
          targetId: handover.toUserId,
          ticketId: item.ticketId,
          action: "TICKET_HANDED_OVER",
          details: {
            ticketId: item.ticketId,
            handoverId: handover.id,
            fromUserId: handover.fromUserId,
            toUserId: handover.toUserId,
          },
        },
      });
    }

    await transaction.ticketHandover.update({
      where: { id: handover.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    await notifyUser(transaction, {
      userId: handover.fromUserId,
      ticketId: handover.items[0]?.ticketId,
      title: "Handover accepted",
        type: "HANDOVER",
      body: `${handover.items.length} ticket${handover.items.length === 1 ? "" : "s"} moved to the incoming shift.`,
      dedupeKey: handoverAcceptedKey(handover.id),
    });
  });
}

export async function declineHandover(
  prisma: PrismaClient,
  input: {
    actor: HandoverActor;
    handoverId: string;
    reason: string;
  },
): Promise<void> {
  if (input.actor.role !== "CS_EXECUTIVE") {
    throw new AuthorizationError("FORBIDDEN");
  }
  const reason = input.reason.trim();
  if (!reason) throw new Error(HANDOVER_ERRORS.DECLINE_REASON);

  await prisma.$transaction(async (transaction) => {
    const handover = await transaction.ticketHandover.findUniqueOrThrow({
      where: { id: input.handoverId },
      include: { items: { take: 1 } },
    });
    if (handover.toUserId !== input.actor.id) {
      throw new Error(HANDOVER_ERRORS.NOT_RECIPIENT);
    }
    if (handover.status !== "PENDING") {
      throw new Error(HANDOVER_ERRORS.NOT_PENDING);
    }

    await transaction.ticketHandover.update({
      where: { id: handover.id },
      data: { status: "DECLINED", declineReason: reason },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: handover.fromUserId,
        action: "HANDOVER_DECLINED",
        details: { handoverId: handover.id, reason },
      },
    });
    await notifyUser(transaction, {
      userId: handover.fromUserId,
      ticketId: handover.items[0]?.ticketId,
      title: "Handover declined",
        type: "HANDOVER",
      body: reason,
      dedupeKey: handoverDeclinedKey(handover.id),
    });
  });
}

export async function cancelHandover(
  prisma: PrismaClient,
  input: { actor: HandoverActor; handoverId: string },
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const handover = await transaction.ticketHandover.findUniqueOrThrow({
      where: { id: input.handoverId },
    });
    if (
      input.actor.role !== "ADMIN" &&
      handover.fromUserId !== input.actor.id
    ) {
      throw new Error(HANDOVER_ERRORS.NOT_SENDER);
    }
    if (handover.status !== "PENDING") {
      throw new Error(HANDOVER_ERRORS.NOT_PENDING);
    }
    await transaction.ticketHandover.update({
      where: { id: handover.id },
      data: { status: "CANCELLED" },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: handover.toUserId,
        action: "HANDOVER_CANCELLED",
        details: { handoverId: handover.id },
      },
    });
  });
}

async function handoverShiftContext(
  db: Db,
  now: Date,
  recipient: HandoverRecipient,
): Promise<ShiftContext | null> {
  if (recipient.shiftId && recipient.workDate) {
    return { shiftId: recipient.shiftId, workDate: recipient.workDate };
  }
  const shifts = await db.shift.findMany({
    where: { active: true },
    select: { id: true, startTime: true, endTime: true },
  });
  const live = liveShiftWindows(shifts, now);
  return live.next[0] ?? live.current[0] ?? null;
}

function windowKeys(windows: readonly LiveShiftWindow[]): Set<string> {
  return new Set(
    windows.map((window) => `${window.shiftId}:${dateKey(window.workDate)}`),
  );
}
