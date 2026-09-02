import type { TicketStatus } from "./status";

export type DeskGroupKey =
  | "new"
  | "open"
  | "pending"
  | "on-hold"
  | "solved";

export const DESK_GROUPS: ReadonlyArray<{
  key: DeskGroupKey;
  label: string;
  statuses: readonly TicketStatus[];
}> = [
  { key: "new", label: "New", statuses: ["NEW"] },
  { key: "open", label: "Open", statuses: ["OPEN"] },
  { key: "pending", label: "Pending", statuses: ["PENDING_CUSTOMER"] },
  { key: "on-hold", label: "On hold", statuses: ["ON_HOLD"] },
  { key: "solved", label: "Solved", statuses: ["RESOLVED", "CLOSED"] },
];

/**
 * Groups the visible page of tickets by triage state, dropping empty groups so
 * the dashboard only renders sections that hold work. Order is fixed so the
 * table does not reshuffle between loads.
 */
export function groupTicketsByDeskStatus<T extends { status: TicketStatus }>(
  rows: readonly T[],
): Array<{ key: DeskGroupKey; label: string; rows: T[] }> {
  return DESK_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    rows: rows.filter((row) => group.statuses.includes(row.status)),
  })).filter((group) => group.rows.length > 0);
}
