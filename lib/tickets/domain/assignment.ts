import type { AppRole } from "../../auth/authorization";

export type TicketActor = {
  id: string;
  role: AppRole;
};

export const ASSIGNMENT_ERRORS = {
  NOT_ADMIN: "Only an Admin can assign tickets",
  NOT_EXECUTIVE: "Assignee must be an active CS Executive",
  NOT_SELF_ASSIGNABLE: "Assignee must be an active Admin or CS Executive",
  SELF_ONLY: "A self-assignment must target the acting user",
  ALREADY_ASSIGNED: "This ticket is already assigned",
  NOT_IN_QUEUE: "Only queued tickets can be assigned",
  NOT_ASSIGNABLE: "Assign only to Present executives (Online, Busy, or On Break)",
  NOT_ASSIGNED: "This ticket is already in the queue",
  NOT_RELEASABLE: "Only the current owner or an Admin can release a ticket",
  REASON_REQUIRED: "Write a short reason before releasing this ticket.",
  VIEWS_QUEUE_FORBIDDEN:
    "Claim and Release from Ticket Management are Admin only. Use Support Desk.",
} as const;

export type TicketAssignmentSource = "AUTO" | "ADMIN" | "SELF";

/**
 * Admins may hold and work tickets, but only by taking them themselves. Round
 * robin (`AUTO`) and Admin-directed routing (`ADMIN`) stay executive-only so
 * shift coverage and sign-off blocking keep working.
 */
export function rolesAssignableBySource(
  source: TicketAssignmentSource,
): readonly AppRole[] {
  return source === "SELF" ? ["ADMIN", "CS_EXECUTIVE"] : ["CS_EXECUTIVE"];
}

export function isQueuedWorkTicket(ticket: {
  actionable: boolean;
  status: string;
}): boolean {
  return ticket.actionable && ticket.status !== "CLOSED";
}
