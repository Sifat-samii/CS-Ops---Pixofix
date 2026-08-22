import { mailboxPurpose } from "../domain/mailbox-purpose";
import type { TicketCategory } from "../domain/category";
import { evaluateSla } from "../domain/sla";
import type { TicketPriority } from "../domain/priority";
import type { TicketStatus } from "../domain/status";
import type { TicketRow } from "../../../app/components/ticket-table";

export function toTicketRow(ticket: {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  status: TicketStatus;
  priority: TicketPriority;
  firstResponseDueAt: Date;
  resolutionDueAt: Date;
  firstRespondedAt: Date | null;
  resolvedAt: Date | null;
  slaPausedAt: Date | null;
  slaPausedMs: number;
  createdAt: Date;
  category: TicketCategory;
  projectReference: string | null;
  clientDueAt: Date | null;
  clientDueLabel: string | null;
  actionable: boolean;
  mailbox: { address: string };
  assignment?: { assignee?: { id: string; name: string } | null } | null;
}): TicketRow {
  const sla = evaluateSla(
    {
      firstResponseDueAt: ticket.firstResponseDueAt,
      resolutionDueAt: ticket.resolutionDueAt,
      firstRespondedAt: ticket.firstRespondedAt,
      resolvedAt: ticket.resolvedAt,
      pausedAt: ticket.slaPausedAt,
      pausedMs: ticket.slaPausedMs,
    },
    new Date(),
  );
  return {
    id: ticket.id,
    number: ticket.number,
    subject: ticket.subject,
    customerEmail: ticket.customerEmail,
    status: ticket.status,
    priority: ticket.priority,
    assigneeName: ticket.assignment?.assignee?.name ?? null,
    assigneeId: ticket.assignment?.assignee?.id ?? null,
    createdAt: ticket.createdAt,
    mailboxAddress: ticket.mailbox.address,
    mailboxLabel:
      mailboxPurpose(ticket.mailbox.address) === "PORTAL"
        ? "Portal mail"
        : "Client mail",
    category: ticket.category,
    projectReference: ticket.projectReference,
    clientDueAt: ticket.clientDueAt,
    clientDueLabel: ticket.clientDueLabel,
    actionable: ticket.actionable,
    slaBreached: sla.firstResponseBreached || sla.resolutionBreached,
    slaLabel: sla.resolutionBreached
      ? "BREACHED"
      : sla.firstRespondedAt
        ? "Responded"
        : remainingLabel(ticket.firstResponseDueAt),
  };
}

function remainingLabel(dueAt: Date) {
  const remainingMs = dueAt.getTime() - Date.now();
  if (remainingMs <= 0) {
    return "BREACHED";
  }
  const hours = Math.floor(remainingMs / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m`;
}
