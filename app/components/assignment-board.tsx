"use client";

import Link from "next/link";

import type {
  AssignmentBoard,
  AssignmentCard,
} from "../../lib/tickets/server/assignment-board";
import { AssignTicketForm } from "./ticket-forms";
import { DeskRefresh } from "./desk-refresh";
import { PageHeader } from "./page-header";

const STATUS_LABEL: Record<string, string> = {
  ONLINE: "Online",
  BUSY: "Busy",
  ON_BREAK: "On Break",
};

export function AssignmentBoardView({
  agents,
  board,
}: {
  agents: Array<{ id: string; name: string }>;
  board: AssignmentBoard;
}) {
  return (
    <section>
      <DeskRefresh />
      <PageHeader
        kicker="Workspace"
        subtitle="Dispatch queued work to present CS executives"
        title="Assignment"
      />
      <div className="flex gap-4 overflow-x-auto pb-2">
        <QueueColumn agents={agents} tickets={board.queue} />
        {board.columns.map((column) => (
          <ExecutiveColumn
            assignedCount={column.assignedCount}
            employeeId={column.employeeId}
            key={column.userId}
            name={column.name}
            status={column.status}
            tickets={column.tickets}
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
            <li className="rounded-xl bg-white/[0.03] p-3" key={ticket.id}>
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
  assignedCount,
  employeeId,
  name,
  status,
  tickets,
}: {
  assignedCount: number;
  employeeId: string;
  name: string;
  status: string;
  tickets: AssignmentCard[];
}) {
  const droppable = status === "BUSY" || status === "ON_BREAK";

  return (
    <section
      aria-label={name}
      className="ui-panel min-w-[18rem] shrink-0 p-4"
      onDragOver={(event) => {
        if (droppable) {
          event.preventDefault();
        }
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
            <li className="rounded-xl bg-white/[0.03] p-3" key={ticket.id}>
              <TicketCard ticket={ticket} />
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
