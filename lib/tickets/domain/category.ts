export const TICKET_CATEGORIES = [
  "NEW_ORDER",
  "REVISION",
  "APPROVAL",
  "FEEDBACK",
  "COMMUNICATION",
  "INTERNAL_COMMUNICATION",
  "SYSTEM_NOTIFICATION",
  "OOO_BOUNCE",
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const OPERATOR_TICKET_CATEGORIES = [
  "NEW_ORDER",
  "REVISION",
  "APPROVAL",
  "FEEDBACK",
  "COMMUNICATION",
  "INTERNAL_COMMUNICATION",
] as const satisfies readonly TicketCategory[];

export function typeSelectOptions(current: TicketCategory): TicketCategory[] {
  if ((OPERATOR_TICKET_CATEGORIES as readonly string[]).includes(current)) {
    return [...OPERATOR_TICKET_CATEGORIES];
  }
  return [...OPERATOR_TICKET_CATEGORIES, current];
}

export const INTAKE_CHANNELS = ["EMAIL", "PORTAL", "EXTERNAL_LINK"] as const;

export type IntakeChannel = (typeof INTAKE_CHANNELS)[number];

export function isActionableCategory(category: TicketCategory): boolean {
  return category !== "OOO_BOUNCE";
}
