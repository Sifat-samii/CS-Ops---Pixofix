import type { IntakeChannel, TicketCategory } from "./category";
import type { TicketPriority } from "./priority";
import type { TicketStatus } from "./status";
import type { TicketWorkstream } from "./workstream";

export const AUTO_CLOSE_RESOLVED_AFTER_MS = 4 * 24 * 60 * 60 * 1000;
export const AUTO_CLOSE_REASON = "Auto-closed after 4 days solved";
export const FOLLOW_UP_CREATED_REASON = "Follow-up created from closed ticket";

export type FollowUpSource = {
  id: string;
  mailboxId: string;
  gmailThreadId: string;
  subject: string;
  customerEmail: string;
  customerName: string | null;
  clientId: string | null;
  tags: string[];
  category: TicketCategory;
  intakeChannel: IntakeChannel;
  projectReference: string | null;
  priority: TicketPriority;
  workstream: TicketWorkstream;
  actionable: boolean;
};

export function shouldCreateFollowUp(
  status: TicketStatus,
  actionable: boolean,
): boolean {
  return status === "CLOSED" && actionable;
}

export function isDueForAutoClose(
  resolvedAt: Date | null,
  now: Date,
): boolean {
  if (!resolvedAt) {
    return false;
  }
  return now.getTime() - resolvedAt.getTime() >= AUTO_CLOSE_RESOLVED_AFTER_MS;
}

export function followUpTicketData(
  parent: FollowUpSource,
  overrides: Partial<
    Omit<FollowUpSource, "id" | "mailboxId" | "gmailThreadId">
  > = {},
) {
  return {
    mailboxId: parent.mailboxId,
    gmailThreadId: parent.gmailThreadId,
    subject: overrides.subject ?? parent.subject,
    customerEmail: overrides.customerEmail ?? parent.customerEmail,
    customerName: overrides.customerName ?? parent.customerName,
    clientId: overrides.clientId ?? parent.clientId,
    tags: overrides.tags ?? parent.tags,
    category: overrides.category ?? parent.category,
    intakeChannel: overrides.intakeChannel ?? parent.intakeChannel,
    projectReference: overrides.projectReference ?? parent.projectReference,
    priority: overrides.priority ?? parent.priority,
    workstream: overrides.workstream ?? parent.workstream,
    actionable: overrides.actionable ?? parent.actionable,
    followUpOfId: parent.id,
  };
}
