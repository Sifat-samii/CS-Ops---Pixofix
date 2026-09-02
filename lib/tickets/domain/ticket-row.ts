import type { TicketCategory } from "./category";
import type { TicketPriority } from "./priority";
import type { SlaDisplayState } from "./sla-display";
import type { TicketStatus } from "./status";

/**
 * List DTO for Views, Assignment, and leftover desk tables.
 * `toTicketRow` is the adapter from a loaded ticket onto this interface.
 */
export type TicketRow = {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  customerName: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeName?: string | null;
  assigneeId?: string | null;
  createdAt: Date;
  lastActivityAt: Date;
  clientId: string | null;
  clientName: string | null;
  slaLabel: string;
  slaBreached: boolean;
  slaState: SlaDisplayState;
  mailboxAddress: string;
  mailboxLabel: string;
  category: TicketCategory;
  categoryLabel: string;
  needsFirstResponse: boolean;
  projectReference: string | null;
  clientDueAt: Date | null;
  clientDueLabel: string | null;
  actionable: boolean;
  aiSummary: string | null;
  unreadInbound: boolean;
  messageCount: number;
  tags?: string[];
  followers: Array<{ id: string; name: string }>;
};
