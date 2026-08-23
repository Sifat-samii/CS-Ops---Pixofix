import type { TicketRow } from "../../../app/components/ticket-table";
import type {
  PrismaClient,
  TicketAssignmentSource,
} from "../../../generated/prisma/client";
import type { AvailabilityStatus } from "../../availability/domain/status";
import { listPresentExecutives } from "../../availability/server/availability-service";
import { toTicketRow } from "./presenters";

export type AssignmentCard = TicketRow & {
  source: TicketAssignmentSource | null;
};

export type AssignmentColumn = {
  userId: string;
  name: string;
  employeeId: string;
  status: AvailabilityStatus;
  assignedCount: number;
  tickets: AssignmentCard[];
};

export type AssignmentBoard = {
  queue: AssignmentCard[];
  columns: AssignmentColumn[];
};

export async function listAssignmentBoard(
  prisma: PrismaClient,
): Promise<AssignmentBoard> {
  const present = await listPresentExecutives(prisma);
  const presentIds = present.map((row) => row.user.id);
  const tickets = await prisma.ticket.findMany({
    where: {
      actionable: true,
      status: { not: "CLOSED" },
      OR: [
        { assignment: null },
        presentIds.length > 0
          ? { assignment: { assigneeId: { in: presentIds } } }
          : { id: { in: [] } },
      ],
    },
    include: {
      assignment: { include: { assignee: true } },
      mailbox: true,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const queue = tickets
    .filter((ticket) => !ticket.assignment)
    .map((ticket) => toAssignmentCard(ticket));
  const byAssignee = new Map<string, AssignmentCard[]>();
  for (const ticket of tickets) {
    const assigneeId = ticket.assignment?.assigneeId;
    if (!assigneeId) {
      continue;
    }
    const list = byAssignee.get(assigneeId) ?? [];
    list.push(toAssignmentCard(ticket));
    byAssignee.set(assigneeId, list);
  }
  return {
    queue,
    columns: present.map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      employeeId: row.user.employeeId,
      status: row.status,
      assignedCount: byAssignee.get(row.user.id)?.length ?? 0,
      tickets: byAssignee.get(row.user.id) ?? [],
    })),
  };
}

function toAssignmentCard(ticket: Parameters<typeof toTicketRow>[0] & {
  assignment?: {
    source: TicketAssignmentSource;
    assignee?: { id: string; name: string } | null;
  } | null;
}): AssignmentCard {
  return {
    ...toTicketRow(ticket),
    source: ticket.assignment?.source ?? null,
  };
}
