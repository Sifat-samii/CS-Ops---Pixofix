export const TICKET_STATUSES = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "PENDING_CUSTOMER",
  "RESOLVED",
  "CLOSED",
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

const ALLOWED_TRANSITIONS: Readonly<Record<TicketStatus, readonly TicketStatus[]>> =
  {
    NEW: ["OPEN", "IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"],
    OPEN: ["IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"],
    IN_PROGRESS: ["OPEN", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"],
    PENDING_CUSTOMER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
    RESOLVED: ["CLOSED", "OPEN"],
    CLOSED: ["OPEN"],
  };

export function canTransition(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  if (from === to) {
    return false;
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: TicketStatus, to: TicketStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Ticket status cannot change from ${from} to ${to}`);
  }
}

export function statusAfterCustomerReply(current: TicketStatus): TicketStatus {
  return current === "RESOLVED" || current === "CLOSED" ? "OPEN" : current;
}

export function isSlaPaused(status: TicketStatus): boolean {
  return status === "PENDING_CUSTOMER";
}
