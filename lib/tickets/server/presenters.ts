import type { SlaDisplayState } from "../domain/sla-display";
import { slaDisplayState } from "../domain/sla-display";
import { categoryLabel } from "../domain/category-labels";
import { hasUnreadInbound } from "../domain/read-cursor";
import { needsFirstResponse } from "../domain/first-response";
import { mailboxPurpose } from "../domain/mailbox-purpose";
import type { TicketCategory } from "../domain/category";
import { evaluateSla } from "../domain/sla";
import type { TicketPriority } from "../domain/priority";
import type { TicketStatus } from "../domain/status";
import type { TicketRow } from "../../../app/components/ticket-table";

export function toTicketRow(
  ticket: {
    id: string;
    number: string;
    subject: string;
    customerEmail: string;
    customerName?: string | null;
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
    _count?: { messages: number };
    aiInsights?: Array<{ summary: string | null }>;
    messages?: Array<{ sentAt: Date }>;
  },
  options: { lastReadAt?: Date | null; now?: Date } = {},
): TicketRow {
  const now = options.now ?? new Date();
  const sla = evaluateSla(
    {
      firstResponseDueAt: ticket.firstResponseDueAt,
      resolutionDueAt: ticket.resolutionDueAt,
      firstRespondedAt: ticket.firstRespondedAt,
      resolvedAt: ticket.resolvedAt,
      pausedAt: ticket.slaPausedAt,
      pausedMs: ticket.slaPausedMs,
    },
    now,
  );
  const latestInboundAt = ticket.messages?.[0]?.sentAt ?? null;
  const slaState: SlaDisplayState = slaDisplayState({
    dueAt: ticket.firstResponseDueAt,
    now,
    startedAt: ticket.createdAt,
    breached: sla.firstResponseBreached || sla.resolutionBreached,
  });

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
    categoryLabel: categoryLabel(ticket.category),
    needsFirstResponse: needsFirstResponse({
      actionable: ticket.actionable,
      firstRespondedAt: ticket.firstRespondedAt,
    }),
    projectReference: ticket.projectReference,
    clientDueAt: ticket.clientDueAt,
    clientDueLabel: ticket.clientDueLabel,
    actionable: ticket.actionable,
    slaBreached: sla.firstResponseBreached || sla.resolutionBreached,
    slaLabel: sla.resolutionBreached
      ? "BREACHED"
      : sla.firstRespondedAt
        ? "Responded"
        : remainingLabel(ticket.firstResponseDueAt, now),
    aiSummary: ticket.aiInsights?.[0]?.summary ?? null,
    slaState,
    unreadInbound: hasUnreadInbound({
      latestInboundAt,
      lastReadAt: options.lastReadAt ?? null,
    }),
    messageCount: ticket._count?.messages ?? 0,
  };
}

function remainingLabel(dueAt: Date, now: Date) {
  const remainingMs = dueAt.getTime() - now.getTime();
  if (remainingMs <= 0) {
    return "BREACHED";
  }
  const hours = Math.floor(remainingMs / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m`;
}
