"use client";

import Link from "next/link";

import { TICKET_STATUSES } from "../../lib/tickets/domain/status";
import type { TicketRow } from "./ticket-table";
import { TicketTable } from "./ticket-table";
import { PageHeader } from "./page-header";

export function TicketManagementView({
  emptyMessage,
  filters,
  nextHref,
  rows,
}: {
  emptyMessage: string;
  filters: { mailbox: string; q: string; status: string; work: string };
  nextHref: string | null;
  rows: TicketRow[];
}) {
  return (
    <section>
      <PageHeader
        actions={
          <button
            className="ui-btn px-3 py-2"
            disabled={rows.length === 0}
            onClick={() => exportRows(rows)}
            type="button"
          >
            Export CSV
          </button>
        }
        kicker="Workspace"
        subtitle="Power list with the same intelligent desk columns and CSV export."
        title="Ticket Management"
      />
      <form
        action="/workspace/tickets"
        className="mb-4 grid gap-2 rounded-xl border border-border bg-elevated/40 p-3 md:grid-cols-[minmax(12rem,1fr)_auto_auto_auto_auto]"
        method="get"
      >
        <input
          className="ui-field px-3 py-2 text-sm"
          defaultValue={filters.q}
          name="q"
          placeholder="Search number, subject, or customer"
        />
        <select className="ui-field px-3 py-2 text-sm" defaultValue={filters.status} name="status">
          <option value="">All statuses</option>
          {TICKET_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <select className="ui-field px-3 py-2 text-sm" defaultValue={filters.mailbox} name="mailbox">
          <option value="all">All mailboxes</option>
          <option value="client">Client mail</option>
          <option value="portal">Portal mail</option>
        </select>
        <select className="ui-field px-3 py-2 text-sm" defaultValue={filters.work} name="work">
          <option value="all">Work + noise</option>
          <option value="1">Work only</option>
          <option value="0">Noise only</option>
        </select>
        <button className="ui-btn ui-btn-primary px-3 py-2" type="submit">
          Apply
        </button>
      </form>
      <TicketTable emptyMessage={emptyMessage} rows={rows} />
      {nextHref ? (
        <div className="mt-4 flex justify-end">
          <Link className="ui-btn px-3 py-2" href={nextHref}>
            Next page
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function exportRows(rows: TicketRow[]) {
  const headers = [
    "Number",
    "Subject",
    "Customer",
    "Status",
    "Priority",
    "Assignee",
    "SLA",
    "Messages",
    "UnreadInbound",
    "NeedsFirstResponse",
    "Category",
    "ProjectReference",
    "Mailbox",
  ];
  const records = rows.map((row) => [
    row.number,
    row.subject,
    row.customerEmail,
    row.status,
    row.priority,
    row.assigneeName ?? "",
    row.slaState,
    row.messageCount,
    row.unreadInbound,
    row.needsFirstResponse,
    row.categoryLabel,
    row.projectReference ?? "",
    row.mailboxLabel,
  ]);
  const csv = [headers, ...records]
    .map((record) => record.map(csvCell).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "ticket-management.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: string | number | boolean): string {
  let text = String(value);
  if (/^[=+\-@]/u.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}
