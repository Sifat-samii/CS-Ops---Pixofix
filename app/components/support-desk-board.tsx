"use client";

import type { TicketStatus } from "../../lib/tickets/domain/status";
import type { TicketRow } from "./ticket-table";
import { StatusBadge, PriorityBadge } from "./ticket-table";
import Link from "next/link";
import { useActionState } from "react";

import {
  changeStatusFromBoardAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { boardColumnForStatus, canTransition } from "../../lib/tickets/domain/status";

const COLUMNS = [
  { id: "NEW_OPEN", label: "New / Open" },
  { id: "IN_PROGRESS", label: "In Progress" },
  { id: "PENDING_CUSTOMER", label: "Pending Customer" },
  { id: "ON_HOLD", label: "On Hold" },
] as const;

const initialState: TicketActionState = {};

export function SupportDeskBoard({ rows }: { rows: TicketRow[] }) {
  const [state, action] = useActionState(changeStatusFromBoardAction, initialState);

  const grouped = Object.fromEntries(
    COLUMNS.map((column) => [column.id, [] as TicketRow[]]),
  ) as Record<(typeof COLUMNS)[number]["id"], TicketRow[]>;

  for (const row of rows) {
    const column = boardColumnForStatus(row.status);
    if (column === "OTHER") {
      continue;
    }
    grouped[column as (typeof COLUMNS)[number]["id"]].push(row);
  }

  return (
    <div className="space-y-3">
      {state.error ? (
        <p aria-live="polite" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <div className="grid gap-3 xl:grid-cols-4">
        {COLUMNS.map((column) => (
          <BoardColumn
            action={action}
            column={column.id}
            key={column.id}
            label={column.label}
            rows={grouped[column.id]}
          />
        ))}
      </div>
    </div>
  );
}

function BoardColumn({
  action,
  column,
  label,
  rows,
}: {
  action: (formData: FormData) => void;
  column: (typeof COLUMNS)[number]["id"];
  label: string;
  rows: TicketRow[];
}) {
  return (
    <section
      className="ui-panel flex min-h-64 flex-col p-3"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        const ticketId = event.dataTransfer.getData("text/ticket-id");
        const fromStatus = event.dataTransfer.getData(
          "text/ticket-status",
        ) as TicketStatus;
        const toStatus = targetStatusForColumn(column, fromStatus);
        if (!ticketId || !toStatus || !canTransition(fromStatus, toStatus)) {
          return;
        }
        const formData = new FormData();
        formData.set("ticketId", ticketId);
        formData.set("fromStatus", fromStatus);
        formData.set("toStatus", toStatus);
        action(formData);
      }}
    >
      <h2 className="mb-3 text-sm font-semibold">
        {label}
        <span className="ml-2 text-muted">({rows.length})</span>
      </h2>
      <ul className="space-y-2">
        {rows.length === 0 ? (
          <li className="text-sm text-muted">No tickets</li>
        ) : (
          rows.map((row) => (
            <li key={row.id}>
              <article
                className="cursor-grab rounded-xl border border-border bg-white/[0.03] p-3 active:cursor-grabbing"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/ticket-id", row.id);
                  event.dataTransfer.setData("text/ticket-status", row.status);
                }}
              >
                <p className="font-mono text-xs text-accent">
                  <Link className="hover:underline" href={`/workspace/tickets/${row.id}`}>
                    {row.number}
                  </Link>
                </p>
                <p className="mt-1 text-sm font-medium">{row.subject}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <StatusBadge status={row.status} />
                  <PriorityBadge priority={row.priority} />
                </div>
              </article>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

function targetStatusForColumn(
  column: (typeof COLUMNS)[number]["id"],
  fromStatus: TicketStatus,
): TicketStatus | null {
  if (column === "NEW_OPEN") {
    return fromStatus === "NEW" ? "OPEN" : "OPEN";
  }
  if (column === "IN_PROGRESS") {
    return "IN_PROGRESS";
  }
  if (column === "PENDING_CUSTOMER") {
    return "PENDING_CUSTOMER";
  }
  if (column === "ON_HOLD") {
    return "ON_HOLD";
  }
  return null;
}
