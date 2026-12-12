import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { pickOnlineAssignee } from "../../availability/domain/pick";
import { assignDedupeKey } from "../../notifications/domain/dedupe-keys";
import { notifyUser } from "../../notifications/server/notification-service";
import {
  listUserIdsWithRunningAssignedShift,
  listUserIdsWithRunningOvertime,
} from "../../presence/server/presence-service";
import { parseReleaseReason } from "../domain/release-reason";
import { AUTO_SIGN_OFF_RELEASE_REASON } from "../../attendance/domain/shift-boundary";
import {
  ASSIGNMENT_ERRORS,
  isQueuedWorkTicket,
  rolesAssignableBySource,
  type TicketActor,
  type TicketAssignmentSource,
} from "../domain/assignment";
import { CLIENT_SUPPORT_WORKSTREAM } from "../domain/workstream";
import { transitionTicket } from "./transition";

type Db = PrismaClient | Prisma.TransactionClient;

const queueWhere = {
  actionable: true,
  workstream: CLIENT_SUPPORT_WORKSTREAM,
  status: { not: "CLOSED" as const },
  assignment: null,
};

const assignedWorkWhere = {
  actionable: true,
  workstream: CLIENT_SUPPORT_WORKSTREAM,
  status: { not: "CLOSED" as const },
};

export async function countAssignedWorkTickets(
  db: Db,
  assigneeId: string,
): Promise<number> {
  return db.ticketAssignment.count({
    where: {
      assigneeId,
      ticket: assignedWorkWhere,
    },
  });
}

export async function createTicketAssignment(
  db: Prisma.TransactionClient,
  input: {
    ticketId: string;
    assigneeId: string;
    actorId: string;
    source: TicketAssignmentSource;
  },
) {
  const ticket = await db.ticket.findUniqueOrThrow({
    where: { id: input.ticketId },
    include: { assignment: true },
  });
  if (ticket.assignment) {
    throw new Error(ASSIGNMENT_ERRORS.ALREADY_ASSIGNED);
  }
  if (!isQueuedWorkTicket(ticket)) {
    throw new Error(ASSIGNMENT_ERRORS.NOT_IN_QUEUE);
  }
  if (input.source === "SELF" && input.assigneeId !== input.actorId) {
    throw new Error(ASSIGNMENT_ERRORS.SELF_ONLY);
  }

  const allowedRoles = rolesAssignableBySource(input.source);
  const assignee = await db.user.findFirst({
    where: {
      id: input.assigneeId,
      role: { in: [...allowedRoles] },
      accountStatus: "ACTIVE",
    },
  });
  if (!assignee) {
    throw new Error(
      input.source === "SELF"
        ? ASSIGNMENT_ERRORS.NOT_SELF_ASSIGNABLE
        : ASSIGNMENT_ERRORS.NOT_EXECUTIVE,
    );
  }

  if (input.source === "ADMIN") {
    await assertAssigneeIsPresent(db, assignee.id);
  }

  await db.ticketAssignment.create({
    data: {
      ticketId: ticket.id,
      assigneeId: assignee.id,
      source: input.source,
    },
  });
  await db.auditLog.create({
      data: {
        actorId: input.actorId,
        targetId: assignee.id,
        ticketId: ticket.id,
        action: "TICKET_ASSIGNED",
      details: {
        ticketId: ticket.id,
        ticketNumber: ticket.number,
        source: input.source,
      },
    },
  });
  await notifyUser(db, {
    userId: assignee.id,
    ticketId: ticket.id,
    title: "Ticket assigned to you",
        type: "ASSIGNMENT",
    body: `${ticket.number}: ${ticket.subject}`,
    dedupeKey: assignDedupeKey(ticket.id, assignee.id),
  });
  if (ticket.status === "NEW") {
    await transitionTicket(db, {
      ticketId: ticket.id,
      actorId: input.actorId,
      toStatus: "OPEN",
      reason:
        assignee.role === "ADMIN"
          ? "Assigned to an Admin"
          : "Assigned to a CS Executive",
    });
  }
  return db.ticket.findUniqueOrThrow({
    where: { id: ticket.id },
    include: { assignment: true },
  });
}

export async function assignTicket(
  prisma: PrismaClient,
  input: { ticketId: string; assigneeId: string; actor: TicketActor },
) {
  if (input.actor.role !== "ADMIN") {
    throw new Error(ASSIGNMENT_ERRORS.NOT_ADMIN);
  }

  return prisma.$transaction((transaction) =>
    createTicketAssignment(transaction, {
      ticketId: input.ticketId,
      assigneeId: input.assigneeId,
      actorId: input.actor.id,
      source: "ADMIN",
    }),
  );
}

export async function reassignTicket(
  prisma: PrismaClient,
  input: { ticketId: string; assigneeId: string; actor: TicketActor },
): Promise<void> {
  if (input.actor.role !== "ADMIN") {
    throw new Error(ASSIGNMENT_ERRORS.NOT_ADMIN);
  }

  await prisma.$transaction(async (transaction) => {
    const [assignment, assignee, pendingHandovers] = await Promise.all([
      transaction.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: input.ticketId },
        include: { ticket: { select: { number: true, subject: true } } },
      }),
      transaction.user.findFirst({
        where: {
          id: input.assigneeId,
          role: "CS_EXECUTIVE",
          accountStatus: "ACTIVE",
        },
        select: { id: true },
      }),
      transaction.ticketHandover.findMany({
        where: {
          status: "PENDING",
          items: { some: { ticketId: input.ticketId } },
        },
        select: { id: true, fromUserId: true, toUserId: true },
      }),
    ]);
    if (!assignee) {
      throw new Error(ASSIGNMENT_ERRORS.NOT_EXECUTIVE);
    }

    if (pendingHandovers.length > 0) {
      await transaction.ticketHandover.updateMany({
        where: { id: { in: pendingHandovers.map(({ id }) => id) } },
        data: { status: "CANCELLED" },
      });
    }
    await transaction.ticketAssignment.update({
      where: { ticketId: input.ticketId },
      data: {
        assigneeId: assignee.id,
        source: "ADMIN",
        assignedAt: new Date(),
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: assignee.id,
        ticketId: input.ticketId,
        action: "TICKET_REASSIGNED",
        details: {
          ticketId: input.ticketId,
          ticketNumber: assignment.ticket.number,
          fromUserId: assignment.assigneeId,
          toUserId: assignee.id,
          cancelledHandoverIds: pendingHandovers.map(({ id }) => id),
        },
      },
    });
    await notifyUser(transaction, {
      userId: assignee.id,
      ticketId: input.ticketId,
      title: "Ticket assigned to you",
        type: "ASSIGNMENT",
      body: `${assignment.ticket.number}: ${assignment.ticket.subject}`,
      dedupeKey: assignDedupeKey(input.ticketId, assignee.id),
    });
  });
}

/**
 * Returns a ticket to the unassigned queue. The current owner can hand work
 * back, and an Admin can pull work off anyone. Pending handovers that reference
 * the ticket are cancelled so no batch points at unowned work.
 */
export async function releaseTicket(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor; reason?: string },
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const assignment = await transaction.ticketAssignment.findUnique({
      where: { ticketId: input.ticketId },
      include: { ticket: { select: { number: true, subject: true } } },
    });
    if (!assignment) {
      throw new Error(ASSIGNMENT_ERRORS.NOT_ASSIGNED);
    }
    if (
      input.actor.role !== "ADMIN" &&
      assignment.assigneeId !== input.actor.id
    ) {
      throw new Error(ASSIGNMENT_ERRORS.NOT_RELEASABLE);
    }
    const reason =
      input.actor.role === "CS_EXECUTIVE"
        ? parseReleaseReason(input.reason)
        : null;

    const pendingHandovers = await transaction.ticketHandover.findMany({
      where: {
        status: "PENDING",
        items: { some: { ticketId: input.ticketId } },
      },
      select: { id: true },
    });
    if (pendingHandovers.length > 0) {
      await transaction.ticketHandover.updateMany({
        where: { id: { in: pendingHandovers.map(({ id }) => id) } },
        data: { status: "CANCELLED" },
      });
    }

    await transaction.ticketAssignment.delete({
      where: { ticketId: input.ticketId },
    });
    if (reason) {
      await transaction.ticketRelease.create({
        data: {
          ticketId: input.ticketId,
          releasedById: input.actor.id,
          previousAssigneeId: assignment.assigneeId,
          reason,
        },
      });
      const admins = await transaction.user.findMany({
        where: { role: "ADMIN", accountStatus: "ACTIVE" },
        select: { id: true },
      });
      for (const admin of admins) {
        await notifyUser(transaction, {
          userId: admin.id,
          ticketId: input.ticketId,
          title: "Ticket returned to the queue",
          type: "TICKET_UPDATE",
          body: `${assignment.ticket.number}: ${reason}`,
          dedupeKey: null,
        });
      }
    }
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: assignment.assigneeId,
        ticketId: input.ticketId,
        action: "TICKET_RELEASED",
        details: {
          ticketId: input.ticketId,
          ticketNumber: assignment.ticket.number,
          fromUserId: assignment.assigneeId,
          cancelledHandoverIds: pendingHandovers.map(({ id }) => id),
        },
      },
    });
    if (assignment.assigneeId !== input.actor.id) {
      await notifyUser(transaction, {
        userId: assignment.assigneeId,
        ticketId: input.ticketId,
        title: "Ticket returned to the queue",
        type: "TICKET_UPDATE",
        body: `${assignment.ticket.number}: ${assignment.ticket.subject}`,
        dedupeKey: null,
      });
    }
  });
}

export async function releaseAssignedWorkForAutoSignOff(
  prisma: PrismaClient,
  input: { userId: string; now?: Date },
): Promise<number> {
  const now = input.now ?? new Date();
  const assignments = await prisma.ticketAssignment.findMany({
    where: {
      assigneeId: input.userId,
      ticket: assignedWorkWhere,
    },
    include: { ticket: { select: { number: true, subject: true } } },
  });
  if (assignments.length === 0) {
    return 0;
  }
  await prisma.$transaction(async (transaction) => {
    const admins = await transaction.user.findMany({
      where: { role: "ADMIN", accountStatus: "ACTIVE" },
      select: { id: true },
    });
    for (const assignment of assignments) {
      const pendingHandovers = await transaction.ticketHandover.findMany({
        where: {
          status: "PENDING",
          items: { some: { ticketId: assignment.ticketId } },
        },
        select: { id: true },
      });
      if (pendingHandovers.length > 0) {
        await transaction.ticketHandover.updateMany({
          where: { id: { in: pendingHandovers.map(({ id }) => id) } },
          data: { status: "CANCELLED" },
        });
      }
      await transaction.ticketAssignment.delete({
        where: { ticketId: assignment.ticketId },
      });
      await transaction.ticketRelease.create({
        data: {
          ticketId: assignment.ticketId,
          releasedById: input.userId,
          previousAssigneeId: assignment.assigneeId,
          reason: AUTO_SIGN_OFF_RELEASE_REASON,
          cause: "AUTO_SIGN_OFF",
        },
      });
      for (const admin of admins) {
        await notifyUser(transaction, {
          userId: admin.id,
          ticketId: assignment.ticketId,
          title: "Ticket returned to the queue",
          type: "TICKET_UPDATE",
          body: `${assignment.ticket.number}: ${AUTO_SIGN_OFF_RELEASE_REASON}`,
          dedupeKey: null,
          now,
        });
      }
      await transaction.auditLog.create({
        data: {
          actorId: input.userId,
          targetId: assignment.assigneeId,
          ticketId: assignment.ticketId,
          action: "TICKET_RELEASED",
          details: {
            ticketId: assignment.ticketId,
            ticketNumber: assignment.ticket.number,
            fromUserId: assignment.assigneeId,
            cause: "AUTO_SIGN_OFF",
            cancelledHandoverIds: pendingHandovers.map(({ id }) => id),
          },
        },
      });
    }
  });
  return assignments.length;
}

export async function drainQueue(
  prisma: PrismaClient,
  options: { now?: Date } = {},
): Promise<void> {
  const now = options.now ?? new Date();
  for (let step = 0; step < 200; step += 1) {
    const assigned = await prisma.$transaction(async (transaction) => {
      const next = await transaction.ticket.findFirst({
        where: queueWhere,
        select: { id: true },
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      });
      if (!next) {
        return false;
      }
      const ticket = await transaction.ticket.findUniqueOrThrow({
        where: { id: next.id },
      });
      const assignee = await pickOnlineFromDb(transaction, now);
      if (!assignee) {
        return false;
      }
      try {
        await createTicketAssignment(transaction, {
          ticketId: ticket.id,
          assigneeId: assignee.userId,
          actorId: assignee.userId,
          source: "AUTO",
        });
        return true;
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === ASSIGNMENT_ERRORS.ALREADY_ASSIGNED
        ) {
          return false;
        }
        throw error;
      }
    });
    if (!assigned) {
      return;
    }
  }
}

async function assertAssigneeIsPresent(db: Db, userId: string) {
  const open = await db.availabilityInterval.findFirst({
    where: { userId, endedAt: null },
  });
  if (
    open?.status !== "ONLINE" &&
    open?.status !== "BUSY" &&
    open?.status !== "ON_BREAK"
  ) {
    throw new Error(ASSIGNMENT_ERRORS.NOT_ASSIGNABLE);
  }
}

async function pickOnlineFromDb(db: Db, now: Date) {
  const online = await db.availabilityInterval.findMany({
    where: { endedAt: null, status: "ONLINE" },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          accountStatus: true,
          assignedTickets: {
            where: {
              ticket: {
                actionable: true,
                status: { not: "CLOSED" },
              },
            },
            select: { id: true },
          },
        },
      },
    },
  });
  const executives = online.filter(
    (row) =>
      row.user.role === "CS_EXECUTIVE" && row.user.accountStatus === "ACTIVE",
  );
  const [onShift, onOvertime] = await Promise.all([
    listUserIdsWithRunningAssignedShift(
      db,
      executives.map((row) => row.user.id),
      now,
    ),
    listUserIdsWithRunningOvertime(
      db,
      executives.map((row) => row.user.id),
      now,
    ),
  ]);
  const candidates = executives
    .filter((row) => onShift.has(row.user.id) || onOvertime.has(row.user.id))
    .map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      openCount: row.user.assignedTickets.length,
      onlineSince: row.startedAt,
    }));
  return pickOnlineAssignee(candidates);
}
