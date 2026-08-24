import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { pickOnlineAssignee } from "../../availability/domain/pick";
import type { AppRole } from "../../auth/authorization";
import { assignDedupeKey } from "../../notifications/domain/dedupe-keys";
import { notifyUser } from "../../notifications/server/notification-service";
import {
  ASSIGNMENT_ERRORS,
  isQueuedWorkTicket,
} from "../domain/assignment";
import { transitionTicket } from "./transition";

type TicketActor = { id: string; role: AppRole };
type Db = PrismaClient | Prisma.TransactionClient;

const queueWhere = {
  actionable: true,
  status: { not: "CLOSED" as const },
  assignment: null,
};

const assignedWorkWhere = {
  actionable: true,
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
    source: "AUTO" | "ADMIN" | "SELF";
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

  const assignee = await db.user.findFirst({
    where: {
      id: input.assigneeId,
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  if (!assignee) {
    throw new Error(ASSIGNMENT_ERRORS.NOT_EXECUTIVE);
  }

  if (input.source === "ADMIN") {
    const open = await db.availabilityInterval.findFirst({
      where: { userId: assignee.id, endedAt: null },
    });
    if (open?.status === "ONLINE") {
      throw new Error(ASSIGNMENT_ERRORS.ONLINE);
    }
    if (open?.status !== "BUSY" && open?.status !== "ON_BREAK") {
      throw new Error(ASSIGNMENT_ERRORS.NOT_ASSIGNABLE);
    }
  }

  if (input.source === "SELF" && input.assigneeId !== input.actorId) {
    throw new Error(ASSIGNMENT_ERRORS.NOT_EXECUTIVE);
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
      reason: "Assigned to a CS Executive",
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

export async function drainQueue(prisma: PrismaClient): Promise<void> {
  for (let step = 0; step < 200; step += 1) {
    const assigned = await prisma.$transaction(async (transaction) => {
      const ticket = await transaction.ticket.findFirst({
        where: queueWhere,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (!ticket) {
        return false;
      }
      const assignee = await pickOnlineFromDb(transaction);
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

async function pickOnlineFromDb(db: Db) {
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
  const candidates = online
    .filter(
      (row) =>
        row.user.role === "CS_EXECUTIVE" && row.user.accountStatus === "ACTIVE",
    )
    .map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      openCount: row.user.assignedTickets.length,
      onlineSince: row.startedAt,
    }));
  return pickOnlineAssignee(candidates);
}
