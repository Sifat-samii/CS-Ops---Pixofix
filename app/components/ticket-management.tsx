"use client";

import * as XLSX from "xlsx";

import type { TicketRow } from "./ticket-table";
import { TicketTable } from "./ticket-table";
import { PageHeader } from "./page-header";

export function TicketManagementView({
  emptyMessage,
  nextCursor,
  rows,
}: {
  emptyMessage: string;
  nextCursor: string | null;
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
      <TicketTable emptyMessage={emptyMessage} rows={rows} />
      {nextCursor ? (
        <p className="mt-3 text-sm text-muted">
          More tickets available. Use Support Desk filters for deeper paging in a
          later pass.
        </p>
      ) : null}
    </section>
  );
}

function exportRows(rows: TicketRow[]) {
  const sheet = XLSX.utils.json_to_sheet(
    rows.map((row) => ({
      Number: row.number,
      Subject: row.subject,
      Customer: row.customerEmail,
      Status: row.status,
      Priority: row.priority,
      Assignee: row.assigneeName ?? "",
      SLA: row.slaState,
      Messages: row.messageCount,
      UnreadInbound: row.unreadInbound,
      NeedsFirstResponse: row.needsFirstResponse,
      Category: row.categoryLabel,
      ProjectReference: row.projectReference ?? "",
      Mailbox: row.mailboxLabel,
    })),
  );
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Tickets");
  XLSX.writeFile(book, "ticket-management.csv", { bookType: "csv" });
}
