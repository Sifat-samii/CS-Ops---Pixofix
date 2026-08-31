"use client";

import {
  ArrowUpRight,
  Clock3,
  Mail,
  MessageSquare,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import {
  takeTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import type { SlaDisplayState } from "../../lib/tickets/domain/sla-display";
import type { TicketCategory } from "../../lib/tickets/domain/category";
import { priorityLabel, type TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import {
  priorityBadgeTone,
  slaBadgeTone,
  statusBadgeTone,
} from "../../lib/tickets/domain/status-tone";
import { ticketNumberLabel } from "../../lib/tickets/domain/ticket-number";
import { PersonName } from "./presence-mark";
import { PendingButton } from "./pending-button";
import { TicketChromeBadge } from "./ticket-chrome-badge";
import { TicketOpenLink, ticketTabFromRow } from "./ticket-workspace-tabs";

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

const SLA_TONE: Record<SlaDisplayState, string> = {
  healthy: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  critical: "border-danger/30 bg-danger/10 text-danger",
  breached: "border-danger/35 bg-danger/12 text-danger",
};

export type TicketSelection = {
  groupLabel: string;
  selectedIds: ReadonlySet<string>;
  onToggle: (ticketId: string, selected: boolean) => void;
  onToggleMany: (ticketIds: string[], selected: boolean) => void;
};

/**
 * An executive may only open a ticket assigned to them or that they follow
 * (`assertTicketAccess`), so the unassigned peek must not link rows that would
 * answer 404.
 */
const ALWAYS_OPENABLE = () => true;

const TAKE_TO_OPEN = "Claim this ticket to open it";

export function TicketTable({
  canOpen = ALWAYS_OPENABLE,
  emptyMessage,
  framed = true,
  rows,
  selection,
  showTake = false,
  variant = "standard",
}: {
  canOpen?: (row: TicketRow) => boolean;
  emptyMessage: string;
  framed?: boolean;
  rows: TicketRow[];
  selection?: TicketSelection;
  showTake?: boolean;
  variant?: "standard" | "desk" | "views";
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

  if (variant === "desk") {
    return (
      <DeskTicketList
        canOpen={canOpen}
        rows={rows}
        selection={selection}
        showTake={showTake}
      />
    );
  }

  if (variant === "views") {
    return (
      <ViewsTicketList
        canOpen={canOpen}
        rows={rows}
        selection={selection}
        showTake={showTake}
      />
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
            {showTake ? <th>Claim</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="font-mono text-sm text-accent">
                <TicketOpenLink className="hover:underline" tab={ticketTabFromRow(row)}>
                  {ticketNumberLabel(row.number)}
                  {row.unreadInbound ? (
                    <span className="ml-2 inline-block size-2 rounded-full bg-accent align-middle" />
                  ) : null}
                </TicketOpenLink>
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

function ViewsTicketList({
  canOpen,
  rows,
  selection,
  showTake,
}: {
  canOpen: (row: TicketRow) => boolean;
  rows: TicketRow[];
  selection?: TicketSelection;
  showTake: boolean;
}) {
  const ids = rows.map((row) => row.id);
  const selectedCount = selection
    ? ids.filter((id) => selection.selectedIds.has(id)).length
    : 0;
  const allSelected = selectedCount > 0 && selectedCount === ids.length;

  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[72rem] text-left text-sm">
          <thead className="bg-background/35 text-[10px] font-semibold tracking-[0.11em] text-muted uppercase">
            <tr>
              {selection ? (
                <th className="w-9 px-3 py-2">
                  <input
                    aria-label={`Select all tickets in ${selection.groupLabel}`}
                    checked={allSelected}
                    className="size-3.5 cursor-pointer accent-accent"
                    onChange={(event) =>
                      selection.onToggleMany(ids, event.target.checked)
                    }
                    ref={(node) => {
                      if (node) {
                        node.indeterminate = selectedCount > 0 && !allSelected;
                      }
                    }}
                    type="checkbox"
                  />
                </th>
              ) : null}
              <th className="px-3 py-2">Ticket</th>
              <th className="px-3 py-2">Subject / Requester</th>
              <th className="px-3 py-2">Client</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Priority</th>
              <th className="px-3 py-2">Assignee</th>
              <th className="px-3 py-2">Requested</th>
              <th className="px-3 py-2">Last activity</th>
              <th className="px-3 py-2">SLA</th>
              {showTake ? <th className="px-3 py-2">Action</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                className={`transition-colors hover:bg-accent/[0.025] ${
                  selection?.selectedIds.has(row.id) ? "bg-accent/[0.05]" : ""
                }`}
                key={row.id}
              >
                {selection ? (
                  <td className="px-3 py-2.5">
                    <input
                      aria-label={`Select ticket ${ticketNumberLabel(row.number)}`}
                      checked={selection.selectedIds.has(row.id)}
                      className="size-3.5 cursor-pointer accent-accent"
                      onChange={(event) =>
                        selection.onToggle(row.id, event.target.checked)
                      }
                      type="checkbox"
                    />
                  </td>
                ) : null}
                <td className="px-3 py-2.5 font-mono text-xs">
                  {canOpen(row) ? (
                    <TicketOpenLink className="font-semibold text-accent hover:underline" tab={ticketTabFromRow(row)}>
                      {ticketNumberLabel(row.number)}
                    </TicketOpenLink>
                  ) : (
                    <span className="text-muted">{ticketNumberLabel(row.number)}</span>
                  )}
                  {row.unreadInbound ? (
                    <span className="ml-2 inline-block size-2 rounded-full bg-accent align-middle shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]" />
                  ) : null}
                </td>
                <td className="max-w-sm px-3 py-2.5">
                  {canOpen(row) ? (
                    <TicketOpenLink className="line-clamp-1 font-medium hover:text-accent" tab={ticketTabFromRow(row)}>
                      {row.subject}
                    </TicketOpenLink>
                  ) : (
                    <p className="line-clamp-1 font-medium">{row.subject}</p>
                  )}
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {row.customerName ?? row.customerEmail}
                  </p>
                </td>
                <td className="px-3 py-2.5">
                  {row.clientId && row.clientName ? (
                    <Link className="text-xs font-medium text-accent hover:underline" href={`/clients/${row.clientId}`}>
                      {row.clientName}
                    </Link>
                  ) : (
                    <span className="text-xs text-muted">-</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <TicketChromeBadge className={statusBadgeTone(row.status)}>
                    {statusLabel(row.status)}
                  </TicketChromeBadge>
                </td>
                <td className="px-3 py-2.5">
                  <ViewsPriorityBadge priority={row.priority} />
                </td>
                <td className="px-3 py-2.5 text-xs text-muted">
                  {row.assigneeId && row.assigneeName ? (
                    <PersonName name={row.assigneeName} userId={row.assigneeId} />
                  ) : (
                    "Unassigned"
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                  <time dateTime={toIso(row.createdAt)}>{formatDeskDate(row.createdAt)}</time>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                  <time dateTime={toIso(row.lastActivityAt)}>{formatDeskDate(row.lastActivityAt)}</time>
                </td>
                <td className="px-3 py-2.5">
                  <ViewsSlaBadge label={row.slaLabel} state={row.slaState} />
                </td>
                {showTake ? (
                  <td className="px-3 py-2.5">
                    {!row.assigneeId && row.actionable ? (
                      <TakeTicketButton ticketId={row.id} />
                    ) : (
                      <span className="text-xs text-muted">-</span>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-border lg:hidden">
        {rows.map((row) => (
          <li className="space-y-2 p-4" key={row.id}>
            <div className="flex items-center justify-between gap-2">
              {canOpen(row) ? (
                <TicketOpenLink className="font-mono text-xs font-semibold text-accent" tab={ticketTabFromRow(row)}>
                  {ticketNumberLabel(row.number)}
                </TicketOpenLink>
              ) : (
                <span className="font-mono text-xs font-semibold text-muted">{ticketNumberLabel(row.number)}</span>
              )}
              <time className="text-[11px] text-muted" dateTime={toIso(row.createdAt)}>
                {formatDeskDate(row.createdAt)}
              </time>
            </div>
            {canOpen(row) ? (
              <TicketOpenLink className="block font-medium" tab={ticketTabFromRow(row)}>
                {row.subject}
              </TicketOpenLink>
            ) : (
              <p className="font-medium">{row.subject}</p>
            )}
            <p className="text-xs text-muted">{row.customerName ?? row.customerEmail}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <TicketChromeBadge className={statusBadgeTone(row.status)}>
                {statusLabel(row.status)}
              </TicketChromeBadge>
              <ViewsPriorityBadge priority={row.priority} />
              <ViewsSlaBadge label={row.slaLabel} state={row.slaState} />
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-muted">
              <span className="truncate">
                {row.assigneeName ?? "Unassigned"}
              </span>
              <span className="truncate">{row.clientName ?? "No client linked"}</span>
            </div>
            <p className="text-[11px] text-muted">
              Updated {formatDeskDate(row.lastActivityAt)}
            </p>
            {selection ? (
              <label className="inline-flex items-center gap-2 text-xs text-muted">
                <input
                  checked={selection.selectedIds.has(row.id)}
                  className="size-3.5 cursor-pointer accent-accent"
                  onChange={(event) => selection.onToggle(row.id, event.target.checked)}
                  type="checkbox"
                />
                Select
              </label>
            ) : null}
            {showTake && !row.assigneeId && row.actionable ? (
              <TakeTicketButton ticketId={row.id} />
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function DeskTicketList({
  canOpen,
  rows,
  selection,
  showTake,
}: {
  canOpen: (row: TicketRow) => boolean;
  rows: TicketRow[];
  selection?: TicketSelection;
  showTake: boolean;
}) {
  const ids = rows.map((row) => row.id);
  const selectedInGroup = selection
    ? ids.filter((id) => selection.selectedIds.has(id)).length
    : 0;
  const allSelected = selectedInGroup > 0 && selectedInGroup === ids.length;

  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[68rem] text-left text-sm">
          <thead className="bg-background/35 text-[10px] font-semibold tracking-[0.11em] text-muted uppercase">
            <tr>
              {selection ? (
                <th className="w-9 px-3 py-2.5">
                  <input
                    aria-label={`Select all tickets in ${selection.groupLabel}`}
                    checked={allSelected}
                    className="size-3.5 cursor-pointer accent-accent"
                    onChange={(event) =>
                      selection.onToggleMany(ids, event.target.checked)
                    }
                    ref={(node) => {
                      if (node) {
                        node.indeterminate = selectedInGroup > 0 && !allSelected;
                      }
                    }}
                    type="checkbox"
                  />
                </th>
              ) : null}
              <th className="w-[30%] px-4 py-2.5">Ticket</th>
              <th className="w-[17%] px-4 py-2.5">Requester</th>
              <th className="w-[13%] px-4 py-2.5">Triage</th>
              <th className="w-[12%] px-4 py-2.5">Ownership</th>
              <th className="w-[14%] px-4 py-2.5">Service level</th>
              <th className="px-4 py-2.5 text-right">Activity</th>
              {showTake ? <th className="px-4 py-2.5 text-right">Action</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                className={`group transition-colors hover:bg-accent/[0.025] ${selection?.selectedIds.has(row.id) ? "bg-accent/[0.05]" : ""}`}
                key={row.id}
              >
                {selection ? (
                  <td className="px-3 py-3.5 align-top">
                    <input
                      aria-label={`Select ticket ${ticketNumberLabel(row.number)}`}
                      checked={selection.selectedIds.has(row.id)}
                      className="mt-1 size-3.5 cursor-pointer accent-accent"
                      onChange={(event) =>
                        selection.onToggle(row.id, event.target.checked)
                      }
                      type="checkbox"
                    />
                  </td>
                ) : null}
                <td className="px-4 py-3.5 align-top">
                  <div className="flex items-start gap-3">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${row.unreadInbound ? "bg-accent shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]" : "bg-border"}`} aria-label={row.unreadInbound ? "Unread customer reply" : "Read"} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {canOpen(row) ? (
                          <TicketOpenLink className="font-mono text-[11px] font-semibold text-accent hover:underline" tab={ticketTabFromRow(row)}>{ticketNumberLabel(row.number)}</TicketOpenLink>
                        ) : (
                          <span className="font-mono text-[11px] font-semibold text-muted">{ticketNumberLabel(row.number)}</span>
                        )}
                        {row.needsFirstResponse ? <span className="ui-pill border border-warning/25 bg-warning/10 text-warning">First response</span> : null}
                      </div>
                      {canOpen(row) ? (
                        <TicketOpenLink className="mt-1 flex min-w-0 items-center gap-1 font-medium text-text-primary hover:text-accent" tab={ticketTabFromRow(row)}>
                          <span className="truncate">{row.subject}</span><ArrowUpRight aria-hidden className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100" size={13} />
                        </TicketOpenLink>
                      ) : (
                        <p className="mt-1 truncate font-medium text-text-primary" title={TAKE_TO_OPEN}>{row.subject}</p>
                      )}
                      {row.aiSummary ? <p className="mt-1 line-clamp-1 text-xs leading-5 text-muted">{row.aiSummary}</p> : null}
                      {canOpen(row) ? null : <p className="mt-1 text-[11px] text-muted">{TAKE_TO_OPEN}</p>}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 align-top">
                  <p className="truncate font-medium" title={row.customerEmail}>{row.customerName ?? row.customerEmail}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted"><Mail aria-hidden size={12} />{row.clientName ?? row.mailboxLabel}</p>
                </td>
                <td className="px-4 py-3.5 align-top">
                  <p className="text-xs font-medium text-text-primary">{row.categoryLabel}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted">{row.projectReference ?? "No reference"}</p>
                </td>
                <td className="px-4 py-3.5 align-top">
                  <div className="flex flex-wrap gap-1"><StatusBadge status={row.status} /><PriorityBadge priority={row.priority} /></div>
                  <p className="mt-2 flex items-center gap-1 text-xs text-muted"><UserRound aria-hidden size={12} />{row.assigneeId && row.assigneeName ? <PersonName name={row.assigneeName} userId={row.assigneeId} /> : "Unassigned"}</p>
                </td>
                <td className="px-4 py-3.5 align-top">
                  <span className={`ui-pill border ${SLA_TONE[row.slaState]}`}><span className="mr-1.5 size-1.5 rounded-full bg-current" />{row.slaLabel}</span>
                  <p className={`mt-2 flex items-center gap-1 text-[11px] ${row.clientDueAt ? "text-danger" : "text-muted"}`}><Clock3 aria-hidden size={12} />{formatClientDue(row)}</p>
                </td>
                <td className="px-4 py-3.5 text-right align-top">
                  <p className="inline-flex items-center gap-1 font-mono text-xs text-muted"><MessageSquare aria-hidden size={12} />{row.messageCount}</p>
                  <p className="mt-1 text-[11px] text-muted">Updated {formatDeskDate(row.lastActivityAt)}</p>
                </td>
                {showTake ? <td className="px-4 py-3.5 text-right align-top">{!row.assigneeId && row.actionable ? <TakeTicketButton ticketId={row.id} /> : <span className="text-muted">—</span>}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-border lg:hidden">
        {rows.map((row) => (
          <li className="p-4" key={row.id}>
            <div className="flex items-start gap-3">
              {selection ? (
                <input
                  aria-label={`Select ticket ${ticketNumberLabel(row.number)}`}
                  checked={selection.selectedIds.has(row.id)}
                  className="mt-1 size-3.5 shrink-0 cursor-pointer accent-accent"
                  onChange={(event) => selection.onToggle(row.id, event.target.checked)}
                  type="checkbox"
                />
              ) : null}
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${row.unreadInbound ? "bg-accent shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]" : "bg-border"}`} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  {canOpen(row) ? (
                    <TicketOpenLink className="font-mono text-[11px] font-semibold text-accent" tab={ticketTabFromRow(row)}>{ticketNumberLabel(row.number)}</TicketOpenLink>
                  ) : (
                    <span className="font-mono text-[11px] font-semibold text-muted">{ticketNumberLabel(row.number)}</span>
                  )}
                  <span className="text-[11px] text-muted">{formatDeskDate(row.createdAt)}</span>
                </div>
                {canOpen(row) ? (
                  <TicketOpenLink className="mt-1 block font-medium leading-5 text-text-primary" tab={ticketTabFromRow(row)}>{row.subject}</TicketOpenLink>
                ) : (
                  <p className="mt-1 font-medium leading-5 text-text-primary" title={TAKE_TO_OPEN}>{row.subject}</p>
                )}
                <p className="mt-1 truncate text-xs text-muted">{row.customerEmail}</p>
                {canOpen(row) ? null : <p className="mt-1 text-[11px] text-muted">{TAKE_TO_OPEN}</p>}
                {row.aiSummary ? <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{row.aiSummary}</p> : null}
                <div className="mt-3 flex flex-wrap items-center gap-1.5"><StatusBadge status={row.status} /><PriorityBadge priority={row.priority} />{row.needsFirstResponse ? <span className="ui-pill border border-warning/25 bg-warning/10 text-warning">First response</span> : null}<span className={`ui-pill border ${SLA_TONE[row.slaState]}`}>{row.slaLabel}</span></div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted">
                  <span className="flex min-w-0 items-center gap-1"><UserRound aria-hidden size={12} /><span className="truncate">{row.assigneeName ?? "Unassigned"}</span></span>
                  <span className="flex shrink-0 items-center gap-1"><MessageSquare aria-hidden size={12} />{row.messageCount}</span>
                  {showTake && !row.assigneeId && row.actionable ? <TakeTicketButton ticketId={row.id} /> : null}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function toIso(value: Date): string {
  return new Date(value).toISOString();
}

function formatDeskDate(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }).format(new Date(value));
}

function formatClientDue(row: TicketRow): string {
  if (row.clientDueAt) return `Due ${formatDeskDate(row.clientDueAt)}`;
  return row.clientDueLabel ?? "No client deadline";
}

function ViewsPriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-px text-[10px] font-semibold uppercase tracking-wide ${priorityBadgeTone(priority)}`}
    >
      {priorityLabel(priority)}
    </span>
  );
}

function ViewsSlaBadge({
  label,
  state,
}: {
  label: string;
  state: SlaDisplayState;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-px text-[10px] font-semibold ${slaBadgeTone(state)}`}
    >
      {label}
    </span>
  );
}

function TakeTicketButton({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(takeTicketAction, {} as TicketActionState);
  return (
    <form action={action} className="space-y-1">
      <input name="ticketId" type="hidden" value={ticketId} />
      <PendingButton className="ui-btn px-2 py-1 text-xs" pendingLabel="Claiming…">
        Claim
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
    <span className={`ui-pill border ${tone}`}>{statusLabel(status)}</span>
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
