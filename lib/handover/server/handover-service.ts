import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import type { AppRole } from "../../auth/authorization";
import { AuthorizationError } from "../../auth/guards";
import {
  addUtcDays,
  calendarDateInTimeZone,
  clockTimeInTimeZone,
} from "../../hr/calendar";
import { notifyUser } from "../../notifications/server/notification-service";
import {
  handoverAcceptedKey,
  handoverDeclinedKey,
  handoverReceivedKey,
} from "../../notifications/domain/dedupe-keys";
import {
  isShiftRunningAt,
  liveShiftWorkDate,
} from "../../roster/domain/shift-clock";
import { isOpenAssignedWork } from "../domain/open-work";
import { HANDOVER_ERRORS } from "../domain/errors";
import { incomingShiftId } from "../domain/incoming-shift";

type Db = PrismaClient | Prisma.TransactionClient;
type HandoverActor = { id: string; role: AppRole };

type IncomingContext = {
  shiftId: string;
  workDate: Date;
};

export async function listIncomingShiftExecutives(
  prisma: PrismaClient,
  input: { now?: Date; excludeUserId: string },
): Promise<
  Array<{ id: string; name: string; employeeId: string; present: boolean }>
> {
  const context = await incomingShiftContext(prisma, input.now ?? new Date());
  if (!context) return [];

  const slots = await prisma.rosterSlot.findMany({
    where: {
      shiftId: context.shiftId,
      workDate: context.workDate,
      week: { status: "PUBLISHED" },
      userId: { not: input.excludeUserId },
      user: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
    },
    select: {
      user: {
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
      },
    },
  });

  return slots
    .map(({ user }) => ({
      id: user.id,
      name: user.name,
      employeeId: user.employeeId,
      present: user.availabilityIntervals.length > 0,
    }))
    .sort(
      (left, right) =>
        Number(right.present) - Number(left.present) ||
        left.name.localeCompare(right.name),
    );
}

export async function listHandoverEligibleTickets(
  prisma: PrismaClient,
  userId: string,
) {
  const tickets = await prisma.ticket.findMany({
    where: {
      actionable: true,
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
  const [context, recipients] = await Promise.all([
    incomingShiftContext(prisma, now),
    listIncomingShiftExecutives(prisma, {
      now,
      excludeUserId: input.actor.id,
    }),
  ]);
  if (!context) throw new Error(HANDOVER_ERRORS.NO_RECIPIENT);
  if (!recipients.some((recipient) => recipient.id === input.toUserId)) {
    throw new Error(HANDOVER_ERRORS.NOT_INCOMING);
  }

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
  if (input.actor.role !== "CS_EXECUTIVE") {
    throw new AuthorizationError("FORBIDDEN");
  }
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

async function incomingShiftContext(
  db: Db,
  now: Date,
): Promise<IncomingContext | null> {
  const shifts = await db.shift.findMany({
    where: { active: true },
    select: { id: true, startTime: true, endTime: true },
  });
  const clock = clockTimeInTimeZone(now);
  const shiftId = incomingShiftId(shifts, clock);
  if (!shiftId) return null;
  const current = shifts.find((shift) =>
    isShiftRunningAt(shift.startTime, shift.endTime, clock),
  );
  const incoming = shifts.find((shift) => shift.id === shiftId);
  if (!current || !incoming) return null;

  const today = calendarDateInTimeZone(now);
  const currentWorkDate = liveShiftWorkDate(
    today,
    current.startTime,
    current.endTime,
    clock,
  );
  if (!currentWorkDate) return null;
  const wrapsToNextWorkDate = incoming.startTime < current.startTime;
  return {
    shiftId,
    workDate: wrapsToNextWorkDate
      ? addUtcDays(currentWorkDate, 1)
      : currentWorkDate,
  };
}
