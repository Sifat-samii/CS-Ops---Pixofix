"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import type { AppRole } from "../../lib/auth/authorization";
import {
  acceptHandoverAction,
  cancelHandoverAction,
  createHandoverAction,
  declineHandoverAction,
  type HandoverActionState,
} from "../(protected)/workspace/handover/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";
import { PersonName, PresenceLabel } from "./presence-mark";

type TicketRow = {
  id: string;
  number: string;
  subject: string;
  status: string;
  priority: string;
  clientDueAt: string | null;
};

type Person = { id: string; name: string; employeeId: string };

type HandoverRow = {
  id: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";
  summary: string;
  declineReason: string;
  createdAt: string;
  acceptedAt: string | null;
  workDate: string;
  fromUser: Person;
  toUser: Person;
  shiftName: string;
  tickets: TicketRow[];
};

const emptyState: HandoverActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-55";

export function HandoverWorkspace({
  actor,
  handovers,
  recipients,
  tickets,
}: {
  actor: { id: string; role: AppRole };
  handovers: HandoverRow[];
  recipients: Array<Person & { present: boolean }>;
  tickets: TicketRow[];
}) {
  if (actor.role === "ADMIN") {
    return <AdminHandovers handovers={handovers} />;
  }
  return (
    <ExecutiveHandovers
      actorId={actor.id}
      handovers={handovers}
      recipients={recipients}
      tickets={tickets}
    />
  );
}

function ExecutiveHandovers({
  actorId,
  handovers,
  recipients,
  tickets,
}: {
  actorId: string;
  handovers: HandoverRow[];
  recipients: Array<Person & { present: boolean }>;
  tickets: TicketRow[];
}) {
  const incoming = handovers.filter(
    (handover) => handover.toUser.id === actorId && handover.status === "PENDING",
  );
  const sent = handovers.filter((handover) => handover.fromUser.id === actorId);
  const [tab, setTab] = useState<"outgoing" | "incoming">("outgoing");

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="Shift change"
        subtitle="Transfer ownership safely. Tickets move only after the incoming executive accepts."
        title="Ticket handover"
        titleId="page-title"
      />
      <div className="mb-5 flex w-fit gap-1 rounded-xl border border-border bg-background/60 p-1">
        <TabButton active={tab === "outgoing"} onClick={() => setTab("outgoing")}>
          Outgoing
        </TabButton>
        <TabButton active={tab === "incoming"} onClick={() => setTab("incoming")}>
          Incoming{incoming.length > 0 ? ` (${incoming.length})` : ""}
        </TabButton>
      </div>

      {tab === "outgoing" ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
          <CreateHandoverForm recipients={recipients} tickets={tickets} />
          <SentHandovers handovers={sent} />
        </div>
      ) : incoming.length === 0 ? (
        <EmptyState
          body="New batches appear here when an outgoing executive sends work to you."
          title="No handovers are waiting"
        />
      ) : (
        <div className="space-y-4">
          {incoming.map((handover) => (
            <IncomingHandover key={handover.id} row={handover} />
          ))}
        </div>
      )}
    </section>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`rounded-lg px-3 py-1.5 text-sm ${
        active
          ? "bg-accent/15 font-medium text-accent"
          : "text-muted hover:bg-white/5 hover:text-text-primary"
      }`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function CreateHandoverForm({
  recipients,
  tickets,
}: {
  recipients: Array<Person & { present: boolean }>;
  tickets: TicketRow[];
}) {
  const [state, action] = useActionState(createHandoverAction, emptyState);
  const [selected, setSelected] = useState(() => new Set(tickets.map(({ id }) => id)));
  const [recipient, setRecipient] = useState(recipients[0]?.id ?? "");
  const [summary, setSummary] = useState({
    completed: "",
    needsAction: "",
    atRisk: "",
    commitments: "",
  });
  const hasSummary = Object.values(summary).some((value) => value.trim().length > 0);
  const unavailable = tickets.length === 0 || recipients.length === 0;
  const selectedRecipient = recipients.find((person) => person.id === recipient);

  return (
    <form action={action} className="ui-panel space-y-5 p-5">
      <div>
        <h2 className="text-lg font-semibold">Prepare outgoing handover</h2>
        <p className="mt-1 text-sm text-muted">
          All open assigned tickets are selected by default. They remain yours while acknowledgment is pending.
        </p>
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          body="There is no actionable assigned work available to hand over."
          title="No open tickets"
        />
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Tickets</legend>
          {tickets.map((ticket) => (
            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-3 py-3 hover:bg-white/[0.03]"
              key={ticket.id}
            >
              <input
                checked={selected.has(ticket.id)}
                className="mt-1"
                name="ticketIds"
                onChange={(event) => {
                  const next = new Set(selected);
                  if (event.target.checked) next.add(ticket.id);
                  else next.delete(ticket.id);
                  setSelected(next);
                }}
                type="checkbox"
                value={ticket.id}
              />
              <TicketPreview ticket={ticket} />
            </label>
          ))}
        </fieldset>
      )}

      <label className="block text-sm font-medium">
        Incoming executive
        <select
          className={`${fieldClass} mt-1`}
          disabled={recipients.length === 0}
          name="toUserId"
          onChange={(event) => setRecipient(event.target.value)}
          required
          value={recipient}
        >
          {recipients.length === 0 ? <option value="">No incoming executive</option> : null}
          {recipients.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} · {person.employeeId}{person.present ? " · Present" : ""}
            </option>
          ))}
        </select>
        {selectedRecipient ? (
          <span className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-elevated/40 px-3 py-2 text-xs">
            <PersonName
              className="font-medium text-text-primary"
              name={selectedRecipient.name}
              userId={selectedRecipient.id}
            />
            <PresenceLabel
              className="shrink-0 text-muted"
              fallback={selectedRecipient.present ? "Present" : "Not present"}
              userId={selectedRecipient.id}
            />
          </span>
        ) : null}
        {recipients.length === 0 ? (
          <span className="mt-2 block text-sm text-warning">
            No executive is rostered on the next shift. Ask Admin.
          </span>
        ) : null}
      </label>

      <fieldset className="grid gap-3 md:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Shift summary</legend>
        {([
          ["completed", "Completed this shift"],
          ["needsAction", "Still needs action"],
          ["atRisk", "Urgent / at risk"],
          ["commitments", "Client commitments"],
        ] as const).map(([name, label]) => (
          <label className="text-sm font-medium" key={name}>
            {label}
            <textarea
              className={`${fieldClass} mt-1 min-h-24 resize-y`}
              name={name}
              onChange={(event) =>
                setSummary((current) => ({ ...current, [name]: event.target.value }))
              }
              placeholder="Add concise context"
              value={summary[name]}
            />
          </label>
        ))}
      </fieldset>

      <PendingButton
        disabled={unavailable || selected.size === 0 || !recipient || !hasSummary}
        pendingLabel="Sending handover…"
      >
        Send for acknowledgment
      </PendingButton>
      <ActionFeedback state={state} />
    </form>
  );
}

function SentHandovers({ handovers }: { handovers: HandoverRow[] }) {
  return (
    <aside className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">My sent handovers</h2>
        <p className="mt-1 text-sm text-muted">Recent batches and their acknowledgment status.</p>
      </div>
      {handovers.length === 0 ? (
        <EmptyState body="Your submitted batches will appear here." title="Nothing sent yet" />
      ) : (
        handovers.map((handover) => <SentHandover key={handover.id} row={handover} />)
      )}
    </aside>
  );
}

function SentHandover({ row }: { row: HandoverRow }) {
  const [state, action] = useActionState(cancelHandoverAction, emptyState);
  return (
    <article className="ui-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">To {row.toUser.name}</p>
          <p className="mt-1 text-xs text-muted">{formatDateTime(row.createdAt)}</p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      {row.status === "PENDING" ? (
        <p className="mt-3 text-sm font-medium text-warning">Waiting for acknowledgment</p>
      ) : null}
      {row.declineReason ? (
        <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          Declined: {row.declineReason}
        </p>
      ) : null}
      <div className="mt-3 space-y-1">
        {row.tickets.map((ticket) => (
          <TicketLink key={ticket.id} ticket={ticket} />
        ))}
      </div>
      {row.status === "PENDING" ? (
        <form action={action} className="mt-4">
          <input name="handoverId" type="hidden" value={row.id} />
          <PendingButton className="ui-btn px-3 py-1.5 text-xs" pendingLabel="Cancelling…">
            Cancel
          </PendingButton>
          <ActionFeedback state={state} />
        </form>
      ) : null}
    </article>
  );
}

function IncomingHandover({ row }: { row: HandoverRow }) {
  const [acceptState, acceptAction] = useActionState(acceptHandoverAction, emptyState);
  const [declineState, declineAction] = useActionState(declineHandoverAction, emptyState);
  return (
    <article className="ui-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">From {row.fromUser.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {row.shiftName} · {formatWorkDate(row.workDate)} · {row.tickets.length} ticket{row.tickets.length === 1 ? "" : "s"}
          </p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-border bg-background/40 p-4 font-sans text-sm leading-6 text-text-primary">
        {row.summary}
      </pre>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        {row.tickets.map((ticket) => (
          <div className="rounded-xl border border-border p-3" key={ticket.id}>
            <TicketPreview ticket={ticket} />
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <form action={acceptAction}>
          <input name="handoverId" type="hidden" value={row.id} />
          <PendingButton pendingLabel="Accepting…">Accept handover</PendingButton>
          <ActionFeedback state={acceptState} />
        </form>
        <form action={declineAction} className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <input name="handoverId" type="hidden" value={row.id} />
          <label className="sr-only" htmlFor={`reason-${row.id}`}>Reason for declining</label>
          <input
            className={fieldClass}
            id={`reason-${row.id}`}
            name="reason"
            placeholder="Reason for declining"
            required
          />
          <PendingButton className="ui-btn px-3 py-2" pendingLabel="Declining…">
            Decline
          </PendingButton>
          <ActionFeedback state={declineState} />
        </form>
      </div>
    </article>
  );
}

function AdminHandovers({ handovers }: { handovers: HandoverRow[] }) {
  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={<Link className="ui-btn ui-btn-primary px-4 py-2" href="/workspace/assignment">Open Assignment</Link>}
        kicker="Shift change"
        subtitle="Today’s handover batches. Use Assignment to resolve stuck ownership."
        title="Ticket handover"
        titleId="page-title"
      />
      {handovers.length === 0 ? (
        <EmptyState body="Pending, accepted, and declined batches for today appear here." title="No handovers today" />
      ) : (
        <div className="space-y-3">
          {handovers.map((row) => (
            <AdminHandover key={row.id} row={row} />
          ))}
        </div>
      )}
    </section>
  );
}

function AdminHandover({ row }: { row: HandoverRow }) {
  const [state, action] = useActionState(cancelHandoverAction, emptyState);
  return (
    <article className="ui-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{row.fromUser.name} → {row.toUser.name}</p>
          <p className="mt-1 text-sm text-muted">
            {row.shiftName} · {formatWorkDate(row.workDate)} · {formatDateTime(row.createdAt)}
          </p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {row.tickets.map((ticket) => <TicketLink key={ticket.id} ticket={ticket} />)}
      </div>
      {row.declineReason ? <p className="mt-3 text-sm text-danger">Declined: {row.declineReason}</p> : null}
      {row.status === "PENDING" ? (
        <form action={action} className="mt-4">
          <input name="handoverId" type="hidden" value={row.id} />
          <PendingButton className="ui-btn px-3 py-1.5 text-xs" pendingLabel="Cancelling…">
            Cancel stuck handover
          </PendingButton>
          <ActionFeedback state={state} />
        </form>
      ) : null}
    </article>
  );
}

function TicketPreview({ ticket }: { ticket: TicketRow }) {
  return (
    <span className="min-w-0 text-sm">
      <span className="block font-semibold text-accent">{ticket.number}</span>
      <span className="block truncate text-text-primary">{ticket.subject}</span>
      <span className="mt-1 block text-xs text-muted">
        {ticket.status.replaceAll("_", " ")} · {ticket.priority}
        {ticket.clientDueAt ? ` · Client due ${formatDateTime(ticket.clientDueAt)}` : ""}
      </span>
    </span>
  );
}

function TicketLink({ ticket }: { ticket: TicketRow }) {
  return (
    <Link className="block truncate text-sm text-accent hover:underline" href={`/workspace/tickets/${ticket.id}`}>
      {ticket.number} · {ticket.subject}
    </Link>
  );
}

function StatusBadge({ status }: { status: HandoverRow["status"] }) {
  const label = status === "PENDING" ? "Waiting for acknowledgment" : status.toLowerCase();
  const tone =
    status === "PENDING"
      ? "border-warning/30 bg-warning/10 text-warning"
      : status === "ACCEPTED"
        ? "border-success/30 bg-success/10 text-success"
        : status === "DECLINED"
          ? "border-danger/30 bg-danger/10 text-danger"
          : "border-border bg-white/5 text-muted";
  return <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${tone}`}>{label}</span>;
}

function EmptyState({ body, title }: { body: string; title: string }) {
  return (
    <div className="ui-panel-dashed">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 max-w-lg text-sm text-muted">{body}</p>
      </div>
    </div>
  );
}

function ActionFeedback({ state }: { state: HandoverActionState }) {
  return (
    <>
      <FormError message={state.error} />
      <p aria-live="polite" className="mt-2 text-sm text-success">{state.success ?? ""}</p>
    </>
  );
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

function formatWorkDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}
