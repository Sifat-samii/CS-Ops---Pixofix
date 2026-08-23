"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  takeTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import type { SlaDisplayState } from "../../lib/tickets/domain/sla-display";
import type { TicketCategory } from "../../lib/tickets/domain/category";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { PersonName } from "./presence-mark";
import { PendingButton } from "./pending-button";

export type TicketRow = {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeName?: string | null;
  assigneeId?: string | null;
  createdAt: Date;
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
};

const SLA_TONE: Record<SlaDisplayState, string> = {
  healthy: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  critical: "border-danger/30 bg-danger/10 text-danger",
  breached: "border-danger/35 bg-danger/12 text-danger",
};

export function TicketTable({
  emptyMessage,
  framed = true,
  rows,
  showTake = false,
}: {
  emptyMessage: string;
  framed?: boolean;
  rows: TicketRow[];
  showTake?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className={framed ? "ui-panel-dashed" : "grid min-h-56 place-items-center p-6 text-center"}>
        <div>
          <h2 className="text-base font-semibold tracking-tight">No tickets yet</h2>
          <p className="ui-subtitle mx-auto">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={framed ? "ui-panel overflow-x-auto" : "overflow-x-auto"}>
      <table className="ui-table">
        <thead>
          <tr>
            <th>Ticket ID</th>
            <th>Mailbox</th>
            <th>From</th>
            <th>Subject</th>
            <th>Category</th>
            <th>Ref</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Agent</th>
            <th>SLA</th>
            <th>Msgs</th>
            <th>Client due</th>
            {showTake ? <th>Take</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="font-mono text-sm text-accent">
                <Link className="hover:underline" href={`/workspace/tickets/${row.id}`}>
                  {row.number}
                  {row.unreadInbound ? (
                    <span className="ml-2 inline-block size-2 rounded-full bg-accent align-middle" />
                  ) : null}
                </Link>
              </td>
              <td className="text-muted">{row.mailboxLabel}</td>
              <td className="font-medium">{row.customerEmail}</td>
              <td className="max-w-xs">
                <p className="truncate text-muted">{row.subject}</p>
                {row.aiSummary ? (
                  <p className="truncate text-xs text-muted">{row.aiSummary}</p>
                ) : null}
              </td>
              <td className="text-muted">
                <span>{row.categoryLabel}</span>
                {row.needsFirstResponse ? (
                  <span className="ml-2 ui-pill border border-warning/35 bg-warning/12 text-warning">
                    Needs first response
                  </span>
                ) : null}
              </td>
              <td className="font-mono text-xs text-muted">
                {row.projectReference ?? "—"}
              </td>
              <td>
                <StatusBadge status={row.status} />
              </td>
              <td>
                <PriorityBadge priority={row.priority} />
              </td>
              <td className="text-muted">
                {row.assigneeId && row.assigneeName ? (
                  <PersonName name={row.assigneeName} userId={row.assigneeId} />
                ) : (
                  "—"
                )}
              </td>
              <td>
                <span className={`ui-pill border ${SLA_TONE[row.slaState]}`}>
                  {row.slaState === "breached" ? row.slaLabel : row.slaState}
                </span>
              </td>
              <td className="font-mono text-xs text-muted">{row.messageCount}</td>
              <td className="font-mono text-xs text-muted">
                {row.clientDueAt
                  ? row.clientDueAt.toISOString()
                  : (row.clientDueLabel ?? "—")}
              </td>
              {showTake ? (
                <td>
                  {!row.assigneeId && row.actionable ? (
                    <TakeTicketButton ticketId={row.id} />
                  ) : (
                    "—"
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TakeTicketButton({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(takeTicketAction, {} as TicketActionState);
  return (
    <form action={action} className="space-y-1">
      <input name="ticketId" type="hidden" value={ticketId} />
      <PendingButton className="ui-btn px-2 py-1 text-xs" pendingLabel="Taking…">
        Take
      </PendingButton>
      {state.error ? (
        <p className="text-xs text-danger">{state.error}</p>
      ) : null}
    </form>
  );
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  const tone =
    status === "RESOLVED" || status === "CLOSED"
      ? "border-success/30 bg-success/10 text-success"
      : status === "ON_HOLD"
        ? "border-muted/30 bg-white/[0.04] text-muted"
        : status === "NEW" || status === "OPEN"
          ? "border-accent/30 bg-accent/10 text-accent"
          : "border-warning/30 bg-warning/10 text-warning";
  return (
    <span className={`ui-pill border ${tone}`}>{status.replaceAll("_", " ")}</span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const tone =
    priority === "CRITICAL"
      ? "border-danger/35 bg-danger/12 text-danger"
      : priority === "HIGH"
        ? "border-warning/35 bg-warning/12 text-warning"
        : priority === "MEDIUM"
          ? "border-accent/30 bg-accent/10 text-accent"
          : "border-success/30 bg-success/10 text-success";
  return <span className={`ui-pill border ${tone}`}>{priority}</span>;
}
