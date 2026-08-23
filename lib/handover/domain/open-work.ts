export function isOpenAssignedWork(ticket: {
  actionable: boolean;
  status: string;
}): boolean {
  return ticket.actionable && ticket.status !== "CLOSED";
}
