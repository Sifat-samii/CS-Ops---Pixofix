export const TICKET_STATUSES = [
  "NEW",
  "OPEN",
  "PENDING_CUSTOMER",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

const ALLOWED_TRANSITIONS: Readonly<Record<TicketStatus, readonly TicketStatus[]>> =
  {
    NEW: ["OPEN", "PENDING_CUSTOMER", "ON_HOLD", "RESOLVED", "CLOSED"],
    OPEN: ["PENDING_CUSTOMER", "ON_HOLD", "RESOLVED", "CLOSED"],
    PENDING_CUSTOMER: ["OPEN", "RESOLVED", "CLOSED"],
    ON_HOLD: ["OPEN", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"],
    RESOLVED: ["CLOSED", "OPEN"],
    CLOSED: [],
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
  return current === "RESOLVED" ? "OPEN" : current;
}

export function statusAfterAgentReply(current: TicketStatus): TicketStatus {
  return current === "NEW" ? "OPEN" : current;
}

export function isSlaPaused(status: TicketStatus): boolean {
  return status === "PENDING_CUSTOMER" || status === "ON_HOLD";
}

export function boardColumnForStatus(status: TicketStatus): string {
  if (status === "NEW") {
    return "NEW";
  }
  if (status === "OPEN") {
    return "OPEN";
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
    case "NEW":
      return "NEW";
    case "NEW_OPEN":
    case "OPEN":
      return "OPEN";
    case "PENDING_CUSTOMER":
      return "PENDING_CUSTOMER";
    case "ON_HOLD":
      return "ON_HOLD";
    default:
      return null;
  }
}
