export function needsFirstResponse(ticket: {
  actionable: boolean;
  firstRespondedAt: Date | null;
}): boolean {
  return ticket.actionable && ticket.firstRespondedAt === null;
}
