"use client";

import { Clock3, GripVertical, MessageSquare, MoveRight, UserRound } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import {
  changeStatusFromBoardAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { boardColumnForStatus, canTransition } from "../../lib/tickets/domain/status";
import { PendingButton } from "./pending-button";
import { PriorityBadge, type TicketRow } from "./ticket-table";

const COLUMNS = [
  { id: "NEW", label: "New", description: "Not yet assigned or touched", tone: "bg-accent" },
  { id: "OPEN", label: "Open", description: "Assigned and being worked", tone: "bg-warning" },
  { id: "PENDING_CUSTOMER", label: "Pending", description: "Waiting for a customer reply", tone: "bg-cyan" },
  { id: "ON_HOLD", label: "On hold", description: "Waiting on a third party", tone: "bg-muted" },
] as const;

type ColumnId = (typeof COLUMNS)[number]["id"];
const initialState: TicketActionState = {};

export function SupportDeskBoard({ rows }: { rows: TicketRow[] }) {
  const [state, action] = useActionState(changeStatusFromBoardAction, initialState);
  const grouped = Object.fromEntries(COLUMNS.map((column) => [column.id, [] as TicketRow[]])) as Record<ColumnId, TicketRow[]>;
  let completedCount = 0;

  for (const row of rows) {
    const column = boardColumnForStatus(row.status);
    if (column !== "OTHER") grouped[column as ColumnId].push(row);
    else completedCount += 1;
  }

  return (
    <div className="space-y-3">
      {state.error ? <p aria-live="polite" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p> : null}
      {completedCount > 0 ? <p className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted">{completedCount} resolved or closed {completedCount === 1 ? "ticket is" : "tickets are"} hidden from the active-work board. Switch to List to review {completedCount === 1 ? "it" : "them"}.</p> : null}
      <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {COLUMNS.map((column) => (
          <BoardColumn action={action} column={column.id} description={column.description} key={column.id} label={column.label} rows={grouped[column.id]} tone={column.tone} />
        ))}
      </div>
    </div>
  );
}

function BoardColumn({ action, column, description, label, rows, tone }: {
  action: (formData: FormData) => void;
  column: ColumnId;
  description: string;
  label: string;
  rows: TicketRow[];
  tone: string;
}) {
  return (
    <section
      className="min-h-72 overflow-hidden rounded-xl border border-border bg-card"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const ticketId = event.dataTransfer.getData("text/ticket-id");
        const fromStatus = event.dataTransfer.getData("text/ticket-status") as TicketStatus;
        const toStatus = targetStatusForColumn(column, fromStatus);
        if (!ticketId || !toStatus || !canTransition(fromStatus, toStatus)) return;
        const formData = new FormData();
        formData.set("ticketId", ticketId);
        formData.set("fromStatus", fromStatus);
        formData.set("toStatus", toStatus);
        action(formData);
      }}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${tone}`} />
          <div><h2 className="text-sm font-semibold">{label}</h2><p className="mt-0.5 text-[11px] text-muted">{description}</p></div>
        </div>
        <span className="rounded-full bg-hover-fill px-2 py-0.5 text-[11px] font-semibold text-muted">{rows.length}</span>
      </header>
      <ul className="space-y-2.5 p-2.5">
        {rows.length === 0 ? (
          <li className="grid min-h-32 place-items-center rounded-lg border border-dashed border-border bg-background/20 px-4 text-center text-xs text-muted">Drop a ticket here</li>
        ) : rows.map((row) => (
          <li key={row.id}>
            <article
              className="group cursor-grab rounded-xl border border-border bg-surface p-3 shadow-[0_2px_8px_rgb(0_0_0_/_0.06)] transition hover:-translate-y-0.5 hover:border-accent/25 hover:shadow-[0_8px_20px_rgb(0_0_0_/_0.10)] active:cursor-grabbing"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData("text/ticket-id", row.id);
                event.dataTransfer.setData("text/ticket-status", row.status);
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {row.unreadInbound ? <span className="size-2 rounded-full bg-accent shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]" title="Unread customer reply" /> : null}
                  <Link className="font-mono text-[11px] font-semibold text-accent hover:underline" href={`/workspace/tickets/${row.id}`}>{row.number}</Link>
                </div>
                <GripVertical aria-hidden className="text-muted/50 opacity-0 transition-opacity group-hover:opacity-100" size={15} />
              </div>
              <Link className="mt-2 line-clamp-2 block text-sm font-semibold leading-5 hover:text-accent" href={`/workspace/tickets/${row.id}`}>{row.subject}</Link>
              <p className="mt-1 truncate text-xs text-muted" title={row.customerEmail}>{row.customerEmail}</p>
              {row.aiSummary ? <p className="mt-2 line-clamp-2 rounded-lg bg-accent/[0.045] px-2.5 py-2 text-[11px] leading-4 text-muted">{row.aiSummary}</p> : null}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <PriorityBadge priority={row.priority} />
                {row.needsFirstResponse ? <span className="ui-pill border border-warning/25 bg-warning/10 text-warning">First response</span> : null}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-[11px] text-muted">
                <span className="flex min-w-0 items-center gap-1"><UserRound aria-hidden size={11} /><span className="truncate">{row.assigneeName ?? "Unassigned"}</span></span>
                <span className="flex items-center justify-end gap-1"><MessageSquare aria-hidden size={11} />{row.messageCount}</span>
                <span className={`col-span-2 flex items-center gap-1 ${row.slaBreached ? "text-danger" : row.slaState === "warning" || row.slaState === "critical" ? "text-warning" : "text-muted"}`}><Clock3 aria-hidden size={11} /><span className="truncate">{row.slaLabel}</span></span>
              </div>
              <MoveTicketForm action={action} row={row} />
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MoveTicketForm({ action, row }: { action: (formData: FormData) => void; row: TicketRow }) {
  const destinations = COLUMNS.map((column) => ({ ...column, status: targetStatusForColumn(column.id, row.status) })).filter((column) => column.status && column.status !== row.status && canTransition(row.status, column.status));
  if (destinations.length === 0) return null;
  return (
    <form action={action} className="mt-3 flex gap-1.5">
      <input name="ticketId" type="hidden" value={row.id} />
      <input name="fromStatus" type="hidden" value={row.status} />
      <label className="sr-only" htmlFor={`move-${row.id}`}>Move {row.number}</label>
      <select className="ui-field h-8 min-w-0 flex-1 px-2 text-[11px]" defaultValue="" id={`move-${row.id}`} name="toStatus" required>
        <option disabled value="">Move to…</option>
        {destinations.map((destination) => <option key={destination.id} value={destination.status ?? ""}>{destination.label}</option>)}
      </select>
      <PendingButton
        className="ui-icon-btn shrink-0"
        pendingLabel="…"
        title="Move ticket"
      >
        <MoveRight aria-hidden size={14} />
        <span className="sr-only">Move {row.number}</span>
      </PendingButton>
    </form>
  );
}

function targetStatusForColumn(column: ColumnId, fromStatus: TicketStatus): TicketStatus | null {
  if (column === "NEW") return fromStatus === "NEW" ? "NEW" : null;
  if (column === "OPEN") return "OPEN";
  if (column === "PENDING_CUSTOMER") return "PENDING_CUSTOMER";
  if (column === "ON_HOLD") return "ON_HOLD";
  return null;
}
