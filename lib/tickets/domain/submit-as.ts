import { canTransition, type TicketStatus } from "./status";

export const SUBMIT_AS_STATUSES = [
  "OPEN",
  "PENDING_CUSTOMER",
  "ON_HOLD",
  "RESOLVED",
] as const satisfies readonly TicketStatus[];

export function submitAsOptions(current: TicketStatus): TicketStatus[] {
  if (current === "CLOSED") {
    return [];
  }
  const options: TicketStatus[] = [current];
  for (const status of SUBMIT_AS_STATUSES) {
    if (status !== current && canTransition(current, status)) {
      options.push(status);
    }
  }
  return options;
}

export function conversationSubmit(
  current: TicketStatus,
  selected: TicketStatus,
): {
  options: TicketStatus[];
  afterStatus: TicketStatus | undefined;
  canSubmitAs: boolean;
} {
  return {
    options: submitAsOptions(current),
    afterStatus: selected === current ? undefined : selected,
    canSubmitAs: canTransition(current, selected),
  };
}
