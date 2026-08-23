import type { TicketCategory } from "./category";

const LABELS: Record<TicketCategory, string> = {
  NEW_ORDER: "New order / Delivery",
  REVISION: "Retouching / Revision",
  APPROVAL: "Approval",
  FEEDBACK: "Feedback",
  COMMUNICATION: "General communication",
  SYSTEM_NOTIFICATION: "System notification",
  OOO_BOUNCE: "OOO / Bounce",
};

export function categoryLabel(category: TicketCategory): string {
  return LABELS[category];
}
