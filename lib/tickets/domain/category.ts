export const TICKET_CATEGORIES = [
  "NEW_ORDER",
  "REVISION",
  "APPROVAL",
  "FEEDBACK",
  "COMMUNICATION",
  "SYSTEM_NOTIFICATION",
  "OOO_BOUNCE",
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const INTAKE_CHANNELS = ["EMAIL", "PORTAL", "EXTERNAL_LINK"] as const;

export type IntakeChannel = (typeof INTAKE_CHANNELS)[number];

export function isActionableCategory(category: TicketCategory): boolean {
  return category !== "OOO_BOUNCE";
}
