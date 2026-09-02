export const TICKET_PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export function priorityLabel(priority: TicketPriority): string {
  return `${priority.slice(0, 1)}${priority.slice(1).toLowerCase()}`;
}

export const DEFAULT_SLA_POLICIES: Readonly<
  Record<
    TicketPriority,
    { firstResponseMinutes: number; resolutionMinutes: number }
  >
> = {
  CRITICAL: { firstResponseMinutes: 15, resolutionMinutes: 4 * 60 },
  HIGH: { firstResponseMinutes: 60, resolutionMinutes: 8 * 60 },
  MEDIUM: { firstResponseMinutes: 4 * 60, resolutionMinutes: 24 * 60 },
  LOW: { firstResponseMinutes: 8 * 60, resolutionMinutes: 72 * 60 },
};
