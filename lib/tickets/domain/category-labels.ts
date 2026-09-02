import type { TicketCategory } from "./category";

const LABELS: Record<TicketCategory, string> = {
  NEW_ORDER: "New order",
  REVISION: "Revision",
  APPROVAL: "Approval",
  FEEDBACK: "Feedback",
  COMMUNICATION: "General communication",
  INTERNAL_COMMUNICATION: "Internal communication",
  SYSTEM_NOTIFICATION: "System notification",
  OOO_BOUNCE: "OOO / Bounce",
};

const INTAKE_LABELS: Record<string, string> = {
  EMAIL: "Email",
  PORTAL: "Portal",
  EXTERNAL_LINK: "External link",
};

export function intakeChannelLabel(channel: string): string {
  return INTAKE_LABELS[channel] ?? channel.replaceAll("_", " ");
}

export function categoryLabel(category: TicketCategory): string {
  return LABELS[category];
}
