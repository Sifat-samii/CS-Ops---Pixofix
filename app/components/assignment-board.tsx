"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  assignTicketAction,
  reassignTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";

import type {
  AssignmentBoard,
  AssignmentCard,
} from "../../lib/tickets/server/assignment-board";
import { AssignTicketForm, ReassignTicketForm } from "./ticket-forms";
import { DeskRefresh } from "./desk-refresh";
import { PageHeader } from "./page-header";

const STATUS_LABEL: Record<string, string> = {
  ONLINE: "Online",
  BUSY: "Busy",
  ON_BREAK: "On Break",
  OFFLINE: "Offline",
  DISABLED: "Disabled",
};

const initialState: TicketActionState = {};

export function AssignmentBoardView({
  agents,
  board,
}: {
  agents: Array<{ id: string; name: string }>;
  board: AssignmentBoard;
}) {
  const [assignState, assignAction] = useActionState(
    assignTicketAction,
    initialState,
  );
  const [reassignState, reassignAction] = useActionState(
    reassignTicketAction,
    initialState,
  );
  const assignableAgents = agents.filter((agent) =>
    board.columns.some(
      (column) =>
        column.userId === agent.id &&
        (column.status === "BUSY" || column.status === "ON_BREAK"),
    ),
  );
  return (
    <section>
      <DeskRefresh />
      <PageHeader
        kicker="Workspace"
        subtitle="Dispatch queued work to present CS executives"
        title="Assignment"
      />
      {assignState.error || reassignState.error ? (
        <p className="mb-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {assignState.error ?? reassignState.error}
        </p>
      ) : null}
      <div className="flex gap-4 overflow-x-auto pb-2">
        <QueueColumn agents={assignableAgents} tickets={board.queue} />
        {board.columns.map((column) => (
          <ExecutiveColumn
            active={column.active}
            agents={agents}
            assignAction={assignAction}
            assignedCount={column.assignedCount}
            employeeId={column.employeeId}
            key={column.userId}
            name={column.name}
            status={column.status}
            tickets={column.tickets}
            reassignAction={reassignAction}
            userId={column.userId}
          />
        ))}
      </div>
    </section>
  );
}

function QueueColumn({
  agents,
  tickets,
}: {
  agents: Array<{ id: string; name: string }>;
  tickets: AssignmentCard[];
}) {
  return (
    <section
      aria-label="Queue"
      className="ui-panel min-w-[18rem] shrink-0 p-4"
    >
      <header className="mb-4">
        <h2 className="text-sm font-semibold">Queue</h2>
        <p className="text-xs text-muted">{tickets.length} waiting</p>
      </header>
      {tickets.length === 0 ? (
        <p className="text-sm text-muted">No tickets waiting in the queue.</p>
      ) : (
        <ul className="space-y-3">
          {tickets.map((ticket) => (
            <li
              className="cursor-grab rounded-xl bg-white/[0.03] p-3 active:cursor-grabbing"
              draggable
              key={ticket.id}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/ticket-id", ticket.id);
                event.dataTransfer.setData("text/ticket-assigned", "false");
              }}
            >
              <TicketCard ticket={ticket} />
              <AssignTicketForm agents={agents} ticketId={ticket.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ExecutiveColumn({
  active,
  agents,
  assignAction,
  assignedCount,
  employeeId,
  name,
  status,
  tickets,
  reassignAction,
  userId,
}: {
  active: boolean;
  agents: Array<{ id: string; name: string }>;
  assignAction: (formData: FormData) => void;
  assignedCount: number;
  employeeId: string;
  name: string;
  status: string;
  tickets: AssignmentCard[];
  reassignAction: (formData: FormData) => void;
  userId: string;
}) {
  const droppable = status === "BUSY" || status === "ON_BREAK";

  return (
    <section
      aria-label={name}
      className="ui-panel min-w-[18rem] shrink-0 p-4"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        const ticketId = event.dataTransfer.getData("text/ticket-id");
        const assigned =
          event.dataTransfer.getData("text/ticket-assigned") === "true";
        if (!ticketId || !active || (!assigned && !droppable)) {
          return;
        }
        const formData = new FormData();
        formData.set("ticketId", ticketId);
        formData.set("assigneeId", userId);
        (assigned ? reassignAction : assignAction)(formData);
      }}
    >
      <header className="mb-4">
        <h2 className="text-sm font-semibold">{name}</h2>
        <p className="text-xs text-muted">{employeeId}</p>
        <p className="mt-1 text-xs text-muted">
          {STATUS_LABEL[status] ?? status} · {assignedCount} assigned
        </p>
        {status === "ONLINE" ? (
          <p className="mt-2 text-xs text-muted">Assigned automatically</p>
        ) : null}
      </header>
      {tickets.length === 0 ? (
        <p className="text-sm text-muted">
          {droppable ? "Drop queued tickets here to assign." : "No tickets yet."}
        </p>
      ) : (
        <ul className="space-y-3">
          {tickets.map((ticket) => (
            <li
              className="cursor-grab rounded-xl bg-white/[0.03] p-3 active:cursor-grabbing"
              draggable
              key={ticket.id}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/ticket-id", ticket.id);
                event.dataTransfer.setData("text/ticket-assigned", "true");
              }}
            >
              <TicketCard ticket={ticket} />
              <ReassignTicketForm agents={agents} ticketId={ticket.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TicketCard({ ticket }: { ticket: AssignmentCard }) {
  return (
    <>
      <Link
        className="font-mono text-xs text-accent hover:underline"
        href={`/workspace/tickets/${ticket.id}`}
      >
        {ticket.number}
      </Link>
      <p className="mt-1 text-sm font-medium">{ticket.subject}</p>
      <p className="mt-1 text-xs text-muted">{ticket.mailboxLabel}</p>
      {ticket.source ? (
        <p className="mt-1 text-xs text-muted">
          {ticket.source === "AUTO" ? "Auto" : ticket.source === "SELF" ? "Self" : "Manual"}
        </p>
      ) : null}
    </>
  );
}
