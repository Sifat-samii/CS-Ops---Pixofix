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
  status: AvailabilityStatus | "OFFLINE" | "DISABLED";
  active: boolean;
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
  const executives = await prisma.user.findMany({
    where: {
      role: "CS_EXECUTIVE",
      OR: [
        { accountStatus: "ACTIVE" },
        {
          assignedTickets: {
            some: { ticket: { actionable: true, status: { not: "CLOSED" } } },
          },
        },
      ],
    },
    select: { id: true, name: true, employeeId: true, accountStatus: true },
    orderBy: { name: "asc" },
  });
  const tickets = await prisma.ticket.findMany({
    where: {
      actionable: true,
      status: { not: "CLOSED" },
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
  const statusByUserId = new Map(
    present.map((row) => [row.user.id, row.status] as const),
  );
  return {
    queue,
    columns: executives.map((user) => ({
      userId: user.id,
      name: user.name,
      employeeId: user.employeeId,
      status:
        user.accountStatus !== "ACTIVE"
          ? "DISABLED"
          : (statusByUserId.get(user.id) ?? "OFFLINE"),
      active: user.accountStatus === "ACTIVE",
      assignedCount: byAssignee.get(user.id)?.length ?? 0,
      tickets: byAssignee.get(user.id) ?? [],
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
