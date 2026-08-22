import Link from "next/link";

import type { TicketCategory } from "../../lib/tickets/domain/category";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { PersonName } from "./presence-mark";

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
  mailboxAddress: string;
  mailboxLabel: string;
  category: TicketCategory;
  projectReference: string | null;
  clientDueAt: Date | null;
  clientDueLabel: string | null;
  actionable: boolean;
};

export function TicketTable({
  emptyMessage,
  framed = true,
  rows,
}: {
  emptyMessage: string;
  framed?: boolean;
  rows: TicketRow[];
}) {
  if (rows.length === 0) {
    return (
      <div className={framed ? "ui-panel-dashed" : "grid min-h-56 place-items-center p-6 text-center"}>
        <div>
          <h2 className="text-base font-semibold tracking-tight">No tickets yet</h2>
          <p className="ui-subtitle mx-auto">
            {emptyMessage}
          </p>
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
            <th>SLA Remaining</th>
            <th>Client due</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="font-mono text-sm text-accent">
                <Link className="hover:underline" href={`/workspace/tickets/${row.id}`}>
                  {row.number}
                </Link>
              </td>
              <td className="text-muted">{row.mailboxLabel}</td>
              <td className="font-medium">{row.customerEmail}</td>
              <td className="max-w-xs truncate text-muted">{row.subject}</td>
              <td className="text-muted">{row.category.replaceAll("_", " ")}</td>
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
                {row.slaBreached ? (
                  <span className="ui-pill bg-danger/90 text-white">
                    {row.slaLabel}
                  </span>
                ) : (
                  <span className="font-mono text-xs text-muted">{row.slaLabel}</span>
                )}
              </td>
              <td className="font-mono text-xs text-muted">
                {row.clientDueAt
                  ? row.clientDueAt.toISOString()
                  : (row.clientDueLabel ?? "—")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  const tone =
    status === "RESOLVED" || status === "CLOSED"
      ? "border-success/30 bg-success/10 text-success"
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
