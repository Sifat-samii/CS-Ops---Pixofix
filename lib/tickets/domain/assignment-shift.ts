import { liveShiftWindows, type LiveShiftWindow } from "../../roster/domain/shift-clock";

export const ASSIGNMENT_SHIFT_FILTERS = [
  "current",
  "next",
  "previous",
  "all",
] as const;

export type AssignmentShiftFilter = (typeof ASSIGNMENT_SHIFT_FILTERS)[number];

export const DEFAULT_ASSIGNMENT_SHIFT_FILTER: AssignmentShiftFilter = "current";

export function parseAssignmentShiftFilter(
  value: string | null | undefined,
): AssignmentShiftFilter {
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === "current" ||
    normalized === "next" ||
    normalized === "previous" ||
    normalized === "all"
  ) {
    return normalized;
  }
  return DEFAULT_ASSIGNMENT_SHIFT_FILTER;
}

export function assignmentShiftWindows(
  shifts: Array<{ id: string; startTime: string; endTime: string }>,
  filter: AssignmentShiftFilter,
  now: Date,
): LiveShiftWindow[] {
  if (filter === "all") {
    return [];
  }
  return liveShiftWindows(shifts, now)[filter];
}

export function filterAssignmentColumns<T extends { userId: string; status: string }>(
  columns: readonly T[],
  input: {
    filter: AssignmentShiftFilter;
    rosteredUserIds: ReadonlySet<string>;
  },
): T[] {
  if (input.filter === "all") {
    return [...columns];
  }
  return columns.filter((column) => input.rosteredUserIds.has(column.userId));
}

export function sortAssignmentColumns<
  T extends { name: string; shiftId: string | null },
>(columns: readonly T[], startByShiftId: ReadonlyMap<string, string>): T[] {
  return [...columns].sort((left, right) => {
    const leftStart = left.shiftId ? startByShiftId.get(left.shiftId) : undefined;
    const rightStart = right.shiftId
      ? startByShiftId.get(right.shiftId)
      : undefined;
    if (!leftStart && !rightStart) {
      return left.name.localeCompare(right.name);
    }
    if (!leftStart) {
      return 1;
    }
    if (!rightStart) {
      return -1;
    }
    const byStart = leftStart.localeCompare(rightStart);
    if (byStart !== 0) {
      return byStart;
    }
    return left.name.localeCompare(right.name);
  });
}

export function assignmentColumnDroppable(status: string): boolean {
  return status === "ONLINE" || status === "BUSY" || status === "ON_BREAK";
}

export type AssignmentMove = {
  ticketId: string;
  toUserId: string | null;
};

export function parseAssignmentDragTicketId(
  getData: (type: string) => string,
): string {
  return (getData("text/ticket-id") || getData("text/plain")).trim();
}

export function moveAssignmentCard<
  T extends { id: string; source?: string | null },
  C extends { userId: string; assignedCount: number; tickets: T[] },
>(
  board: { queue: T[]; columns: C[] },
  move: AssignmentMove,
): { queue: T[]; columns: C[] } {
  if (move.toUserId === null) {
    if (board.queue.some((ticket) => ticket.id === move.ticketId)) {
      return board;
    }
    let released: T | undefined;
    const columns = board.columns.map((column) => {
      const tickets: T[] = [];
      for (const ticket of column.tickets) {
        if (ticket.id === move.ticketId) {
          released = { ...ticket, source: null };
          continue;
        }
        tickets.push(ticket);
      }
      if (tickets.length === column.tickets.length) {
        return column;
      }
      return { ...column, tickets, assignedCount: tickets.length };
    });
    if (!released) {
      return board;
    }
    return {
      queue: [...board.queue, released],
      columns,
    };
  }

  const alreadyOnTarget = board.columns.some(
    (column) =>
      column.userId === move.toUserId &&
      column.tickets.some((ticket) => ticket.id === move.ticketId),
  );
  if (alreadyOnTarget) {
    return board;
  }
  const target = board.columns.find((column) => column.userId === move.toUserId);
  if (!target) {
    return board;
  }

  let moved: T | undefined;
  const queue: T[] = [];
  for (const ticket of board.queue) {
    if (ticket.id === move.ticketId) {
      moved = { ...ticket, source: "ADMIN" };
      continue;
    }
    queue.push(ticket);
  }
  const columns = board.columns.map((column) => {
    const tickets: T[] = [];
    for (const ticket of column.tickets) {
      if (ticket.id === move.ticketId) {
        moved = { ...ticket, source: "ADMIN" };
        continue;
      }
      tickets.push(ticket);
    }
    if (tickets.length === column.tickets.length) {
      return column;
    }
    return { ...column, tickets, assignedCount: tickets.length };
  });
  if (!moved) {
    return board;
  }

  return {
    queue,
    columns: columns.map((column) =>
      column.userId === move.toUserId
        ? {
            ...column,
            tickets: [...column.tickets, moved],
            assignedCount: column.tickets.length + 1,
          }
        : column,
    ),
  };
}
