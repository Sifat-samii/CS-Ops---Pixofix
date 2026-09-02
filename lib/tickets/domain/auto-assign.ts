import type { TicketPriority } from "./priority";

export const AUTO_ASSIGN_LOAD_CAP = 10;

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function autoAssignPriorityRank(priority: string): number {
  if (priority === "CRITICAL" || priority === "HIGH" || priority === "MEDIUM" || priority === "LOW") {
    return PRIORITY_RANK[priority];
  }
  return 4;
}

export function pickNextAutoAssignTicket<
  T extends { id: string; priority: string; createdAt: Date },
>(tickets: readonly T[]): T | null {
  if (tickets.length === 0) {
    return null;
  }
  return (
    [...tickets].sort((left, right) => {
      const byPriority =
        autoAssignPriorityRank(left.priority) -
        autoAssignPriorityRank(right.priority);
      if (byPriority !== 0) {
        return byPriority;
      }
      const byCreated = left.createdAt.getTime() - right.createdAt.getTime();
      if (byCreated !== 0) {
        return byCreated;
      }
      return left.id.localeCompare(right.id);
    })[0] ?? null
  );
}
