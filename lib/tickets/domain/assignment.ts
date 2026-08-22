export const ASSIGNMENT_ERRORS = {
  NOT_ADMIN: "Only an Admin can assign tickets",
  NOT_EXECUTIVE: "Assignee must be an active CS Executive",
  ALREADY_ASSIGNED: "This ticket is already assigned",
  NOT_IN_QUEUE: "Only queued tickets can be assigned",
  ONLINE: "Online executives receive tickets automatically",
  NOT_ASSIGNABLE: "Assign only to Busy or On Break executives",
} as const;

export function isQueuedWorkTicket(ticket: {
  actionable: boolean;
  status: string;
}): boolean {
  return ticket.actionable && ticket.status !== "CLOSED";
}
