import type { TicketStatus } from "./status";

const STATUS_LABELS: Record<TicketStatus, string> = {
  NEW: "New",
  OPEN: "Open",
  PENDING_CUSTOMER: "Pending",
  ON_HOLD: "On hold",
  RESOLVED: "Solved",
  CLOSED: "Closed",
};

export function statusLabel(status: TicketStatus): string {
  return STATUS_LABELS[status];
}
