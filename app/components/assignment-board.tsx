"use client";

import Link from "next/link";
import {
  useActionState,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type DragEvent,
} from "react";

import {
  setTicketAssigneeAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { shiftBadgeTone } from "../../lib/roster/domain/base-shifts";
import { priorityLabel } from "../../lib/tickets/domain/priority";
import {
  DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB,
  queueMailboxEmptyCopy,
  queueMailboxTabAfterUnassign,
  queuedTicketsForMailbox,
  type AssignmentQueueMailboxTab,
} from "../../lib/tickets/domain/assignment-queue";
import {
  assignmentColumnDroppable,
  moveAssignmentCard,
  parseAssignmentDragTicketId,
  type AssignmentMove,
  type AssignmentShiftFilter,
} from "../../lib/tickets/domain/assignment-shift";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { ticketNumberLabel } from "../../lib/tickets/domain/ticket-number";
import {
  priorityBadgeTone,
  statusBadgeTone,
} from "../../lib/tickets/domain/status-tone";
import type {
  AssignmentBoard,
  AssignmentCard,
} from "../../lib/tickets/server/assignment-board";
import { DeskRefresh } from "./desk-refresh";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";
import { AssignTicketForm, ReassignTicketForm } from "./ticket-assignment-forms";
import { TicketChromeBadge } from "./ticket-chrome-badge";
import { TicketOpenLink, ticketTabFromRow } from "./ticket-workspace-tabs";
import { UserAvatar } from "./user-avatar";

const STATUS_LABEL: Record<string, string> = {
  ONLINE: "Online",
  BUSY: "Busy",
  ON_BREAK: "On Break",
  OFFLINE: "Offline",
  DISABLED: "Disabled",
};

const SHIFT_TABS: Array<{
  id: AssignmentShiftFilter;
  tab: string;
  label: string;
}> = [
  { id: "current", tab: "Current", label: "Current shift" },
  { id: "next", tab: "Next", label: "Next shift" },
  { id: "previous", tab: "Previous", label: "Previous shift" },
  { id: "all", tab: "All", label: "All" },
];

const initialState: TicketActionState = {};

export function AssignmentBoardView({
  agents,
  board,
  shift,
}: {
  agents: Array<{ id: string; name: string }>;
  board: AssignmentBoard;
  shift: AssignmentShiftFilter;
}) {
  const [assigneeState, setAssigneeAction] = useActionState(
    setTicketAssigneeAction,
    initialState,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [queueMailbox, setQueueMailbox] = useState<AssignmentQueueMailboxTab>(
    DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB,
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [enteredId, setEnteredId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dragPreviewTimer = useRef(0);
  const [optimisticBoard, previewMove] = useOptimistic(
    board,
    (current, move: AssignmentMove) =>
      moveAssignmentCard(current, move) as AssignmentBoard,
  );
  const assignableAgents = agents.filter((agent) =>
    optimisticBoard.columns.some(
      (column) =>
        column.userId === agent.id && assignmentColumnDroppable(column.status),
    ),
  );
  const selected = useMemo(
    () => findSelectedTicket(optimisticBoard, selectedId),
    [optimisticBoard, selectedId],
  );
  const footerError = assigneeState.error;

  function beginDrag(ticketId: string) {
    window.clearTimeout(dragPreviewTimer.current);
    dragPreviewTimer.current = window.setTimeout(() => {
      setDraggingId(ticketId);
    }, 0);
  }

  function endDrag() {
    window.clearTimeout(dragPreviewTimer.current);
    setDraggingId(null);
  }

  function commitMove(ticketId: string, toUserId: string | null) {
    if (!ticketId) {
      return;
    }
    if (toUserId === null) {
      if (optimisticBoard.queue.some((ticket) => ticket.id === ticketId)) {
        return;
      }
      const ticket = findBoardTicket(optimisticBoard, ticketId);
      setQueueMailbox(
        queueMailboxTabAfterUnassign(queueMailbox, ticket?.mailboxAddress),
      );
    } else {
      const target = optimisticBoard.columns.find(
        (column) => column.userId === toUserId,
      );
      if (
        !target?.active ||
        !assignmentColumnDroppable(target.status) ||
        target.tickets.some((ticket) => ticket.id === ticketId)
      ) {
        return;
      }
    }
    setEnteredId(ticketId);
    startTransition(() => {
      previewMove({ ticketId, toUserId });
      const formData = new FormData();
      formData.set("ticketId", ticketId);
      formData.set("assigneeId", toUserId ?? "");
      setAssigneeAction(formData);
    });
  }

  return (
    <section className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
      <DeskRefresh paused={isPending || Boolean(draggingId)} />
      <div className="flex h-11 shrink-0 items-stretch justify-between gap-4 border-b border-border bg-surface px-4">
        <nav aria-label="Shift" className="flex min-w-0 items-stretch">
          {SHIFT_TABS.map((chip) => {
            const active = shift === chip.id;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                aria-label={chip.label}
                className={`-mb-px flex items-center border-b-2 px-3 text-[13px] tracking-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35 ${
                  active
                    ? "border-accent font-semibold text-text-primary"
                    : "border-transparent font-medium text-muted hover:border-border hover:text-text-primary"
                }`}
                href={
                  chip.id === "current"
                    ? "/workspace/assignment"
                    : `/workspace/assignment?shift=${chip.id}`
                }
                key={chip.id}
              >
                {chip.tab}
              </Link>
            );
          })}
        </nav>
        <span className="flex shrink-0 items-center text-[11px] font-medium tabular-nums tracking-wide text-muted">
          {optimisticBoard.queue.length} waiting
        </span>
      </div>
      {footerError ? (
        <p className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger">
          {footerError}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <QueueColumn
          draggingId={draggingId}
          enteredId={enteredId}
          mailboxTab={queueMailbox}
          onDragEnd={endDrag}
          onDragStart={beginDrag}
          onDropTicket={(ticketId) => commitMove(ticketId, null)}
          onMailboxTab={setQueueMailbox}
          onSelect={setSelectedId}
          selectedId={selectedId}
          tickets={optimisticBoard.queue}
        />
        {optimisticBoard.columns.length === 0 ? (
          <p className="flex min-w-[18rem] items-center px-4 text-sm text-muted">
            {shift === "all"
              ? "No executives to show."
              : "No executives rostered on this shift."}
          </p>
        ) : (
          optimisticBoard.columns.map((column) => (
            <ExecutiveColumn
              active={column.active}
              assignedCount={column.assignedCount}
              draggingId={draggingId}
              employeeId={column.employeeId}
              enteredId={enteredId}
              key={column.userId}
              name={column.name}
              onDragEnd={endDrag}
              onDragStart={beginDrag}
              onDropTicket={(ticketId) => commitMove(ticketId, column.userId)}
              onSelect={setSelectedId}
              selectedId={selectedId}
              shiftId={column.shiftId}
              shiftName={column.shiftName}
              status={column.status}
              tickets={column.tickets}
              userId={column.userId}
            />
          ))
        )}
      </div>
      <div
        aria-label="Assign selected ticket"
        className="border-t border-border bg-background/35 px-4 py-2 shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)]"
        role="region"
      >
        {selected ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 truncate text-xs text-muted">
              <span className="font-mono text-[13px] font-bold tracking-tight text-accent">
                {ticketNumberLabel(selected.ticket.number)}
              </span>{" "}
              selected
            </p>
            {assignableAgents.length === 0 ? (
              <p className="text-xs text-muted">
                Assign only to Present executives.
              </p>
            ) : selected.assigned ? (
              <ReassignTicketForm
                agents={assignableAgents.filter(
                  (agent) => agent.id !== selected.assigneeId,
                )}
                ticketId={selected.ticket.id}
              />
            ) : (
              <AssignTicketForm
                agents={assignableAgents}
                ticketId={selected.ticket.id}
              />
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">
            Select a ticket to assign, or drag it onto a Present executive
            (Online, Busy, or On Break). Drag an assigned ticket back to Queue
            to unassign it.
          </p>
        )}
      </div>
    </section>
  );
}

function useColumnDragOver(droppable: boolean, draggingId: string | null) {
  const [overDepth, setOverDepth] = useState(0);
  const [seenDraggingId, setSeenDraggingId] = useState(draggingId);
  if (seenDraggingId !== draggingId) {
    setSeenDraggingId(draggingId);
    if (!draggingId) {
      setOverDepth(0);
    }
  }

  return {
    active: droppable && overDepth > 0 && Boolean(draggingId),
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      if (!droppable) {
        return;
      }
      event.preventDefault();
      setOverDepth((depth) => depth + 1);
    },
    onDragLeave: () => {
      setOverDepth((depth) => Math.max(0, depth - 1));
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!droppable) {
        event.dataTransfer.dropEffect = "none";
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    },
    reset: () => setOverDepth(0),
  };
}

function QueueColumn({
  draggingId,
  enteredId,
  mailboxTab,
  onDragEnd,
  onDragStart,
  onDropTicket,
  onMailboxTab,
  onSelect,
  selectedId,
  tickets,
}: {
  draggingId: string | null;
  enteredId: string | null;
  mailboxTab: AssignmentQueueMailboxTab;
  onDragEnd: () => void;
  onDragStart: (ticketId: string) => void;
  onDropTicket: (ticketId: string) => void;
  onMailboxTab: (tab: AssignmentQueueMailboxTab) => void;
  onSelect: (ticketId: string) => void;
  selectedId: string | null;
  tickets: AssignmentCard[];
}) {
  const over = useColumnDragOver(true, draggingId);
  const unassignOver =
    over.active && !tickets.some((ticket) => ticket.id === draggingId);
  const visible = queuedTicketsForMailbox(tickets, mailboxTab);
  const clientCount = queuedTicketsForMailbox(tickets, "CLIENT").length;
  const portalCount = queuedTicketsForMailbox(tickets, "PORTAL").length;

  return (
    <section
      aria-label="Queue"
      className={`sticky left-0 z-10 flex h-full w-[18rem] shrink-0 flex-col border-r border-border shadow-[1px_0_12px_rgb(15_23_42_/_0.04)] transition-colors duration-150 ${
        unassignOver
          ? "bg-accent/10 ring-1 ring-inset ring-accent/40"
          : "bg-surface"
      }`}
      onDragEnter={over.onDragEnter}
      onDragLeave={over.onDragLeave}
      onDragOver={over.onDragOver}
      onDrop={(event) => {
        event.preventDefault();
        over.reset();
        const ticketId = parseAssignmentDragTicketId((type) =>
          event.dataTransfer.getData(type),
        );
        if (!ticketId) {
          return;
        }
        onDropTicket(ticketId);
      }}
    >
      <header className="border-b border-border bg-surface px-3 pb-2.5 pt-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-[-0.02em]">Queue</h2>
          <span className="rounded-md bg-hover-fill px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-text-primary">
            {tickets.length}
          </span>
        </div>
        {unassignOver ? (
          <p className="pt-1.5 text-[11px] font-medium text-accent">
            Drop to unassign
          </p>
        ) : null}
        <nav
          aria-label="Queue mailbox"
          className="mt-2 grid grid-cols-2 gap-0.5 rounded-lg bg-hover-fill p-0.5"
          role="tablist"
        >
          <QueueMailboxTab
            active={mailboxTab === "CLIENT"}
            count={clientCount}
            label="Client"
            name="Client mail"
            onSelect={() => onMailboxTab("CLIENT")}
          />
          <QueueMailboxTab
            active={mailboxTab === "PORTAL"}
            count={portalCount}
            label="Portal"
            name="Portal mail"
            onSelect={() => onMailboxTab("PORTAL")}
          />
        </nav>
      </header>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background/50 px-2.5 py-2.5"
        id="assignment-queue-mail"
      >
        {visible.length === 0 ? (
          <p className={`text-sm ${unassignOver ? "text-accent" : "text-muted"}`}>
            {unassignOver
              ? "Release to return this ticket to the queue."
              : queueMailboxEmptyCopy(mailboxTab)}
          </p>
        ) : (
          <ul
            aria-label={
              mailboxTab === "PORTAL"
                ? "Queued portal mail"
                : "Queued client mail"
            }
            className="space-y-2.5"
            role="listbox"
          >
            {visible.map((ticket) => (
              <TicketListItem
                assigned={false}
                dragging={draggingId === ticket.id}
                entered={enteredId === ticket.id}
                key={ticket.id}
                onDragEnd={onDragEnd}
                onDragStart={onDragStart}
                onSelect={onSelect}
                selected={selectedId === ticket.id}
                ticket={ticket}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function QueueMailboxTab({
  active,
  count,
  label,
  name,
  onSelect,
}: {
  active: boolean;
  count: number;
  label: string;
  name: string;
  onSelect: () => void;
}) {
  return (
    <button
      aria-controls="assignment-queue-mail"
      aria-label={`${name}, ${count} waiting`}
      aria-selected={active}
      className={`flex h-7 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 text-[11px] tracking-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35 ${
        active
          ? "bg-surface font-semibold text-text-primary shadow-[0_1px_2px_rgb(15_23_42_/_0.08)]"
          : "font-medium text-muted hover:bg-surface/60 hover:text-text-primary"
      }`}
      onClick={onSelect}
      role="tab"
      type="button"
    >
      {label}
      <span
        className={`rounded px-1 py-px text-[10px] font-semibold tabular-nums ${
          active ? "bg-accent/12 text-accent" : "bg-background/80 text-muted"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function ExecutiveColumn({
  active,
  assignedCount,
  draggingId,
  employeeId,
  enteredId,
  name,
  onDragEnd,
  onDragStart,
  onDropTicket,
  onSelect,
  selectedId,
  shiftId,
  shiftName,
  status,
  tickets,
  userId,
}: {
  active: boolean;
  assignedCount: number;
  draggingId: string | null;
  employeeId: string;
  enteredId: string | null;
  name: string;
  onDragEnd: () => void;
  onDragStart: (ticketId: string) => void;
  onDropTicket: (ticketId: string) => void;
  onSelect: (ticketId: string) => void;
  selectedId: string | null;
  shiftId: string | null;
  shiftName: string | null;
  status: string;
  tickets: AssignmentCard[];
  userId: string;
}) {
  const droppable = assignmentColumnDroppable(status);
  const over = useColumnDragOver(droppable, draggingId);

  return (
    <section
      aria-label={shiftName ? `${name}, ${shiftName}` : name}
      className={`flex h-full w-[18rem] shrink-0 flex-col border-r border-border transition-colors duration-150 ${
        over.active ? "bg-accent/10 ring-1 ring-inset ring-accent/40" : ""
      }`}
      onDragEnter={over.onDragEnter}
      onDragLeave={over.onDragLeave}
      onDragOver={over.onDragOver}
      onDrop={(event) => {
        event.preventDefault();
        over.reset();
        const ticketId = parseAssignmentDragTicketId((type) =>
          event.dataTransfer.getData(type),
        );
        if (!ticketId || !active || !droppable) {
          return;
        }
        onDropTicket(ticketId);
      }}
    >
      <header className="border-b border-border bg-surface px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <PresenceAvatar pipSize="xs" userId={userId}>
            <UserAvatar
              className="h-6 w-6 rounded-full text-[9px]"
              name={name}
              size={24}
              userId={userId}
            />
          </PresenceAvatar>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 className="min-w-0 truncate text-sm font-semibold tracking-[-0.02em]">
                {name}
              </h2>
              {shiftName && shiftId ? (
                <TicketChromeBadge className={shiftBadgeTone(shiftId)}>
                  {shiftName}
                </TicketChromeBadge>
              ) : null}
            </div>
            <p className="truncate text-[11px] text-muted">
              {employeeId}
              {" · "}
              <PresenceLabel
                fallback={STATUS_LABEL[status] ?? status}
                userId={userId}
              />
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-hover-fill px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-text-primary">
            {assignedCount}
          </span>
        </div>
        {over.active ? (
          <p className="mt-1.5 text-[11px] font-medium text-accent">
            Drop to assign
          </p>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background/50 px-2.5 py-2.5">
        {tickets.length === 0 ? (
          <p
            className={`text-sm ${over.active ? "text-accent" : "text-muted"}`}
          >
            {droppable
              ? over.active
                ? "Release to assign here."
                : "Drop queued tickets here to assign."
              : "No tickets yet."}
          </p>
        ) : (
          <ul aria-label={`${name} tickets`} className="space-y-2.5" role="listbox">
            {tickets.map((ticket) => (
              <TicketListItem
                assigned
                dragging={draggingId === ticket.id}
                entered={enteredId === ticket.id}
                key={ticket.id}
                onDragEnd={onDragEnd}
                onDragStart={onDragStart}
                onSelect={onSelect}
                selected={selectedId === ticket.id}
                ticket={ticket}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function TicketListItem({
  assigned,
  dragging,
  entered,
  onDragEnd,
  onDragStart,
  onSelect,
  selected,
  ticket,
}: {
  assigned: boolean;
  dragging: boolean;
  entered: boolean;
  onDragEnd: () => void;
  onDragStart: (ticketId: string) => void;
  onSelect: (ticketId: string) => void;
  selected: boolean;
  ticket: AssignmentCard;
}) {
  return (
    <li className={entered ? "assignment-card-enter" : undefined}>
      <div
        aria-selected={selected}
        className={`cursor-grab select-none rounded-lg border p-2.5 shadow-[0_1px_2px_rgb(15_23_42_/_0.05),0_8px_18px_rgb(15_23_42_/_0.07)] transition-[box-shadow,background-color,border-color,opacity] duration-150 active:cursor-grabbing ${
          dragging ? "opacity-40" : "opacity-100"
        } ${
          selected
            ? "border-accent/30 bg-accent/10 shadow-[inset_3px_0_0_var(--accent),0_1px_2px_rgb(15_23_42_/_0.05),0_8px_18px_rgb(15_23_42_/_0.08)]"
            : "border-border/80 bg-surface hover:border-accent/25 hover:bg-accent/[0.04] hover:shadow-[0_2px_4px_rgb(15_23_42_/_0.06),0_10px_22px_rgb(15_23_42_/_0.09)]"
        }`}
        draggable
        onClick={() => {
          if (dragging) {
            return;
          }
          onSelect(ticket.id);
        }}
        onDragEnd={onDragEnd}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/ticket-id", ticket.id);
          event.dataTransfer.setData("text/plain", ticket.id);
          event.dataTransfer.setData(
            "text/ticket-assigned",
            assigned ? "true" : "false",
          );
          onDragStart(ticket.id);
        }}
        role="option"
      >
        <TicketCard ticket={ticket} />
      </div>
    </li>
  );
}

function TicketCard({ ticket }: { ticket: AssignmentCard }) {
  const tab = ticketTabFromRow(ticket);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0" onClick={(event) => event.stopPropagation()}>
          <TicketOpenLink
            className="inline-flex items-center rounded-md bg-accent/12 px-1.5 py-0.5 font-mono text-[12px] font-bold tracking-tight text-accent hover:bg-accent/18 hover:underline"
            tab={tab}
            title={`Open ${ticketNumberLabel(ticket.number)}`}
          >
            {ticketNumberLabel(ticket.number)}
          </TicketOpenLink>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          <TicketChromeBadge className={statusBadgeTone(ticket.status)}>
            {statusLabel(ticket.status)}
          </TicketChromeBadge>
          <TicketChromeBadge className={priorityBadgeTone(ticket.priority)}>
            {priorityLabel(ticket.priority)}
          </TicketChromeBadge>
        </div>
      </div>
      <div onClick={(event) => event.stopPropagation()}>
        <TicketOpenLink
          className="line-clamp-2 text-[13px] font-semibold leading-4 tracking-[-0.02em] text-text-primary hover:text-accent hover:underline"
          tab={tab}
          title={`Open ${ticketNumberLabel(ticket.number)}`}
        >
          {ticket.subject}
        </TicketOpenLink>
      </div>
      <p className="truncate text-[11px] text-muted">
        {ticket.clientName ?? "No client"}
      </p>
      <div className="flex flex-wrap items-center gap-1 border-t border-border/70 pt-1.5">
        <span className="rounded-full bg-hover-fill px-2 py-0.5 text-[10px] font-medium text-muted">
          {ticket.mailboxLabel}
        </span>
        {ticket.source ? (
          <span className="rounded-full bg-hover-fill px-2 py-0.5 text-[10px] font-medium text-muted">
            {sourceLabel(ticket.source)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function sourceLabel(source: AssignmentCard["source"]): string {
  if (source === "AUTO") {
    return "Auto";
  }
  if (source === "SELF") {
    return "Self";
  }
  if (source === "HANDOVER") {
    return "Handover";
  }
  return "Manual";
}

function findBoardTicket(
  board: AssignmentBoard,
  ticketId: string | null,
): AssignmentCard | null {
  if (!ticketId) {
    return null;
  }
  const queued = board.queue.find((ticket) => ticket.id === ticketId);
  if (queued) {
    return queued;
  }
  for (const column of board.columns) {
    const ticket = column.tickets.find((item) => item.id === ticketId);
    if (ticket) {
      return ticket;
    }
  }
  return null;
}

function findSelectedTicket(
  board: AssignmentBoard,
  selectedId: string | null,
): { ticket: AssignmentCard; assigned: boolean; assigneeId?: string } | null {
  const ticket = findBoardTicket(board, selectedId);
  if (!ticket) {
    return null;
  }
  if (board.queue.some((item) => item.id === ticket.id)) {
    return { ticket, assigned: false };
  }
  for (const column of board.columns) {
    if (column.tickets.some((item) => item.id === ticket.id)) {
      return { ticket, assigned: true, assigneeId: column.userId };
    }
  }
  return null;
}
