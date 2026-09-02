import type { TicketCategory } from "./category";
import { TICKET_CATEGORIES } from "./category";

const ALIASES: Record<string, TicketCategory> = {
  "retouching error": "REVISION",
  "retouching / revision": "REVISION",
  revision: "REVISION",
  "delivery issue": "NEW_ORDER",
  "new order / delivery": "NEW_ORDER",
  "new order": "NEW_ORDER",
  "new project inquiry": "NEW_ORDER",
  new_order: "NEW_ORDER",
  "pricing and invoice": "COMMUNICATION",
  "account and access": "COMMUNICATION",
  "general question": "COMMUNICATION",
  complaint: "FEEDBACK",
  approval: "APPROVAL",
  feedback: "FEEDBACK",
  communication: "COMMUNICATION",
  "internal communication": "INTERNAL_COMMUNICATION",
};

export function mapAiCategoryToTicketCategory(
  raw: string,
): TicketCategory | null {
  const normalized = raw.trim().toLowerCase();
  const upper = normalized.toUpperCase();
  if (TICKET_CATEGORIES.includes(upper as TicketCategory)) {
    return upper as TicketCategory;
  }
  return ALIASES[normalized] ?? null;
}
