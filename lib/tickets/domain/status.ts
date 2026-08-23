export const TICKET_STATUSES = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "PENDING_CUSTOMER",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

const ALLOWED_TRANSITIONS: Readonly<Record<TicketStatus, readonly TicketStatus[]>> =
  {
    NEW: ["OPEN", "IN_PROGRESS", "PENDING_CUSTOMER", "ON_HOLD", "RESOLVED", "CLOSED"],
    OPEN: ["IN_PROGRESS", "PENDING_CUSTOMER", "ON_HOLD", "RESOLVED", "CLOSED"],
    IN_PROGRESS: ["OPEN", "PENDING_CUSTOMER", "ON_HOLD", "RESOLVED", "CLOSED"],
    PENDING_CUSTOMER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
    ON_HOLD: ["OPEN", "IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"],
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
  return status === "PENDING_CUSTOMER" || status === "ON_HOLD";
}

export function boardColumnForStatus(status: TicketStatus): string {
  if (status === "NEW" || status === "OPEN") {
    return "NEW_OPEN";
  }
  if (status === "IN_PROGRESS") {
    return "IN_PROGRESS";
  }
  if (status === "PENDING_CUSTOMER") {
    return "PENDING_CUSTOMER";
  }
  if (status === "ON_HOLD") {
    return "ON_HOLD";
  }
  return "OTHER";
}

export function statusForBoardColumn(column: string): TicketStatus | null {
  switch (column) {
    case "NEW_OPEN":
      return "OPEN";
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "PENDING_CUSTOMER":
      return "PENDING_CUSTOMER";
    case "ON_HOLD":
      return "ON_HOLD";
    default:
      return null;
  }
}
