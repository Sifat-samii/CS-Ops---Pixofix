import type { TicketRow } from "../domain/ticket-row";
import type {
  PrismaClient,
  TicketAssignmentSource,
} from "../../../generated/prisma/client";
import type { AvailabilityStatus } from "../../availability/domain/status";
import { listPresentExecutives } from "../../availability/server/availability-service";
import { addUtcDays, calendarDateInTimeZone, dateKey } from "../../hr/calendar";
import { liveShiftWindows, type LiveShiftWindow } from "../../roster/domain/shift-clock";
import {
  assignmentShiftWindows,
  filterAssignmentColumns,
  parseAssignmentShiftFilter,
  sortAssignmentColumns,
  type AssignmentShiftFilter,
} from "../domain/assignment-shift";
import { CLIENT_SUPPORT_WORKSTREAM } from "../domain/workstream";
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
  shiftId: string | null;
  shiftName: string | null;
  tickets: AssignmentCard[];
};

export type AssignmentBoard = {
  queue: AssignmentCard[];
  columns: AssignmentColumn[];
};

export async function listAssignmentBoard(
  prisma: PrismaClient,
  input: { shift?: AssignmentShiftFilter; now?: Date } = {},
): Promise<AssignmentBoard> {
  const filter = parseAssignmentShiftFilter(input.shift);
  const now = input.now ?? new Date();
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
      workstream: CLIENT_SUPPORT_WORKSTREAM,
      status: { in: ["NEW", "OPEN", "PENDING_CUSTOMER", "ON_HOLD", "RESOLVED"] },
    },
    include: {
      assignment: { include: { assignee: true } },
      mailbox: true,
      client: { select: { id: true, internalName: true } },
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
  const shifts = await prisma.shift.findMany({
    where: { active: true },
    select: { id: true, startTime: true, endTime: true },
  });
  const windows = assignmentShiftWindows(shifts, filter, now);
  const live = liveShiftWindows(shifts, now);
  const rosteredUserIds = new Set<string>();
  const shiftByUserId = new Map<
    string,
    { shiftId: string; shiftName: string; rank: number }
  >();
  const today = calendarDateInTimeZone(now);
  const slots =
    filter === "all"
      ? await prisma.rosterSlot.findMany({
          where: {
            workDate: {
              gte: addUtcDays(today, -1),
              lte: today,
            },
            week: { status: "PUBLISHED" },
            user: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
          },
          select: {
            userId: true,
            shiftId: true,
            workDate: true,
            shift: { select: { name: true } },
          },
        })
      : windows.length > 0
        ? await prisma.rosterSlot.findMany({
            where: {
              OR: windows.map((window) => ({
                shiftId: window.shiftId,
                workDate: window.workDate,
              })),
              week: { status: "PUBLISHED" },
              user: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
            },
            select: {
              userId: true,
              shiftId: true,
              workDate: true,
              shift: { select: { name: true } },
            },
          })
        : [];
  const currentKeys = windowKeys(live.current);
  const nextKeys = windowKeys(live.next);
  const previousKeys = windowKeys(live.previous);
  for (const slot of slots) {
    if (filter !== "all") {
      rosteredUserIds.add(slot.userId);
    }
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
      rank,
    });
  }
  const columns: AssignmentColumn[] = executives.map((user) => {
    const rostered = shiftByUserId.get(user.id);
    return {
      userId: user.id,
      name: user.name,
      employeeId: user.employeeId,
      status:
        user.accountStatus !== "ACTIVE"
          ? "DISABLED"
          : (statusByUserId.get(user.id) ?? "OFFLINE"),
      active: user.accountStatus === "ACTIVE",
      assignedCount: byAssignee.get(user.id)?.length ?? 0,
      shiftId: rostered?.shiftId ?? null,
      shiftName: rostered?.shiftName ?? null,
      tickets: byAssignee.get(user.id) ?? [],
    };
  });
  return {
    queue,
    columns: sortAssignmentColumns(
      filterAssignmentColumns(columns, { filter, rosteredUserIds }),
      new Map(shifts.map((shift) => [shift.id, shift.startTime])),
    ),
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

function windowKeys(windows: readonly LiveShiftWindow[]): Set<string> {
  return new Set(
    windows.map((window) => `${window.shiftId}:${dateKey(window.workDate)}`),
  );
}
