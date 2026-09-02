"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Fragment, useActionState, useState } from "react";

import type { AppRole } from "../../lib/auth/authorization";
import { priorityLabel } from "../../lib/tickets/domain/priority";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import {
  priorityBadgeTone,
  statusBadgeTone,
} from "../../lib/tickets/domain/status-tone";
import { shiftBadgeTone } from "../../lib/roster/domain/base-shifts";
import { ticketNumberLabel } from "../../lib/tickets/domain/ticket-number";
import {
  acceptHandoverAction,
  cancelHandoverAction,
  createHandoverAction,
  declineHandoverAction,
  type HandoverActionState,
} from "../(protected)/workspace/handover/actions";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";
import { TicketChromeBadge } from "./ticket-chrome-badge";
import { TicketOpenLink, ticketTabFromRow } from "./ticket-workspace-tabs";
import { UserAvatar } from "./user-avatar";

type TicketRow = {
  id: string;
  number: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  clientDueAt: string | null;
};

type Person = { id: string; name: string; employeeId: string };

type Recipient = Person & {
  present: boolean;
  shiftId: string | null;
  shiftName: string | null;
};

type AutoReturnRow = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  subject: string;
  releasedByName: string;
  createdAt: string;
};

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
const CREATE_FORM_ID = "handover-create";
const fieldClass =
  "ui-field w-full px-2.5 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-55";
const selectedFill =
  "bg-accent/10 font-medium text-text-primary shadow-[inset_3px_0_0_var(--accent)]";

export function HandoverWorkspace({
  actor,
  handovers,
  recipients,
  tickets,
  autoReturns = [],
}: {
  actor: { id: string; role: AppRole };
  handovers: HandoverRow[];
  recipients: Recipient[];
  tickets: TicketRow[];
  autoReturns?: AutoReturnRow[];
}) {
  if (actor.role === "ADMIN") {
    return <AdminHandovers autoReturns={autoReturns} handovers={handovers} />;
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
  recipients: Recipient[];
  tickets: TicketRow[];
}) {
  const incoming = handovers.filter(
    (handover) => handover.toUser.id === actorId && handover.status === "PENDING",
  );
  const sent = handovers.filter((handover) => handover.fromUser.id === actorId);
  const [tab, setTab] = useState<"outgoing" | "incoming">(
    incoming.length > 0 ? "incoming" : "outgoing",
  );
  const count =
    tab === "outgoing" ? `${tickets.length} open` : `${incoming.length} waiting`;

  return (
    <section className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
      <HandoverToolbar
        chips
        count={count}
        incomingCount={incoming.length}
        onTab={setTab}
        tab={tab}
      />
      {tab === "outgoing" ? (
        <OutgoingBoard recipients={recipients} sent={sent} tickets={tickets} />
      ) : (
        <IncomingBoard incoming={incoming} />
      )}
    </section>
  );
}

function HandoverToolbar({
  admin,
  chips,
  count,
  incomingCount = 0,
  onTab,
  tab,
}: {
  admin?: boolean;
  chips?: boolean;
  count: string;
  incomingCount?: number;
  onTab?: (tab: "outgoing" | "incoming") => void;
  tab?: "outgoing" | "incoming";
}) {
  return (
    <div
      className={`flex h-11 shrink-0 items-stretch gap-4 border-b border-border bg-surface px-4 ${
        chips ? "justify-between" : "justify-end"
      }`}
    >
      {chips && onTab && tab ? (
        <nav
          aria-label="Handover"
          className="flex min-w-0 items-stretch"
          role="tablist"
        >
          <TabChip active={tab === "outgoing"} onClick={() => onTab("outgoing")}>
            Outgoing
          </TabChip>
          <TabChip active={tab === "incoming"} onClick={() => onTab("incoming")}>
            Incoming{incomingCount > 0 ? ` (${incomingCount})` : ""}
          </TabChip>
        </nav>
      ) : null}
      <div className="flex shrink-0 items-center gap-3">
        <span className="text-[11px] font-medium tabular-nums tracking-wide text-muted">
          {count}
        </span>
        <Link className="text-xs font-medium text-accent hover:underline" href="/sop">
          SOP-CS-04
        </Link>
        {admin ? (
          <Link
            className="ui-btn ui-btn-primary px-2.5 py-1 text-xs"
            href="/workspace/assignment"
          >
            Open Assignment
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function TabChip({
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
      aria-selected={active}
      className={`-mb-px flex items-center border-b-2 px-3 text-[13px] tracking-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35 ${
        active
          ? "border-accent font-semibold text-text-primary"
          : "border-transparent font-medium text-muted hover:border-border hover:text-text-primary"
      }`}
      onClick={onClick}
      role="tab"
      type="button"
    >
      {children}
    </button>
  );
}

function OutgoingBoard({
  recipients,
  sent,
  tickets,
}: {
  recipients: Recipient[];
  sent: HandoverRow[];
  tickets: TicketRow[];
}) {
  const [state, action, pending] = useActionState(createHandoverAction, emptyState);
  const [selected, setSelected] = useState(() => new Set(tickets.map(({ id }) => id)));
  const [recipient, setRecipient] = useState(recipients[0]?.id ?? "");
  const [summary, setSummary] = useState({
    completed: "",
    needsAction: "",
    atRisk: "",
    commitments: "",
  });
  const latestPending = sent.find((row) => row.status === "PENDING");
  const [selectedSentId, setSelectedSentId] = useState(latestPending?.id ?? sent[0]?.id ?? "");
  const selectedSent = sent.find((row) => row.id === selectedSentId) ?? null;
  const hasSummary = Object.values(summary).some((value) => value.trim().length > 0);
  const unavailable = tickets.length === 0 || recipients.length === 0;
  const selectedRecipient = recipients.find((person) => person.id === recipient);
  const canSend = !unavailable && selected.size > 0 && Boolean(recipient) && hasSummary;

  return (
    <>
      <div className="grid min-h-0 flex-1 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_22.5rem] xl:overflow-hidden">
        <form
          action={action}
          className="min-h-0 overflow-y-auto border-b border-border px-4 py-3 xl:border-b-0 xl:border-r max-xl:min-h-[28rem]"
          id={CREATE_FORM_ID}
        >
          {tickets.length === 0 ? (
            <EmptyState
              body="There is no actionable assigned work available to hand over."
              title="No open tickets"
            />
          ) : (
            <fieldset>
              <legend className="mb-2 flex w-full items-center justify-between gap-2 text-[11px] font-medium tracking-wide text-muted">
                <label className="flex items-center gap-2 text-text-primary">
                  <input
                    checked={selected.size === tickets.length}
                    onChange={(event) => {
                      setSelected(
                        event.target.checked
                          ? new Set(tickets.map(({ id }) => id))
                          : new Set(),
                      );
                    }}
                    type="checkbox"
                  />
                  Select all
                </label>
                <span>{selected.size} selected</span>
              </legend>
              <div className="divide-y divide-border">
              {tickets.map((ticket) => (
                <div
                  className="flex items-center gap-2 px-1 py-2 hover:bg-accent/[0.04]"
                  key={ticket.id}
                >
                  <input
                    aria-label={`Select ${ticketNumberLabel(ticket.number)}`}
                    checked={selected.has(ticket.id)}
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
                  <TicketChromeRow ticket={ticket} />
                </div>
              ))}
              </div>
            </fieldset>
          )}

          <label className="mt-4 block text-[11px] font-medium tracking-wide text-muted">
            Employee
            <span className="mt-1 flex items-center gap-2">
              {selectedRecipient ? (
                <PresenceAvatar pipSize="xs" userId={selectedRecipient.id}>
                  <UserAvatar
                    className="h-6 w-6 rounded-full text-[8px]"
                    name={selectedRecipient.name}
                    size={24}
                    userId={selectedRecipient.id}
                  />
                </PresenceAvatar>
              ) : null}
              <select
                className={`${fieldClass} min-w-0 flex-1`}
                disabled={recipients.length === 0}
                name="toUserId"
                onChange={(event) => setRecipient(event.target.value)}
                required
                value={recipient}
              >
                {recipients.length === 0 ? (
                  <option value="">No employee</option>
                ) : null}
                {recipients.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name} · {person.employeeId}
                    {person.shiftName ? ` · ${person.shiftName}` : ""}
                    {person.present ? " · Present" : ""}
                  </option>
                ))}
              </select>
              {selectedRecipient?.shiftId && selectedRecipient.shiftName ? (
                <TicketChromeBadge
                  className={shiftBadgeTone(selectedRecipient.shiftId)}
                >
                  {selectedRecipient.shiftName}
                </TicketChromeBadge>
              ) : null}
              {selectedRecipient ? (
                <PresenceLabel
                  className="shrink-0 text-xs text-muted"
                  fallback={selectedRecipient.present ? "Present" : "Not present"}
                  userId={selectedRecipient.id}
                />
              ) : null}
            </span>
            {recipients.length === 0 ? (
              <span className="mt-2 block text-sm text-warning">
                No other executives to hand over to.
              </span>
            ) : null}
          </label>

          <fieldset className="mt-4 grid gap-2 md:grid-cols-2">
            <legend className="mb-2 text-[11px] font-medium tracking-wide text-muted">
              Shift summary
            </legend>
            {(
              [
                ["completed", "Completed this shift"],
                ["needsAction", "Still needs action"],
                ["atRisk", "Urgent / at risk"],
                ["commitments", "Client commitments"],
              ] as const
            ).map(([name, label]) => (
              <label className="text-[11px] font-medium tracking-wide text-muted" key={name}>
                {label}
                <textarea
                  className={`${fieldClass} mt-1 min-h-12 resize-y`}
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
        </form>
        <SentRail
          handovers={sent}
          onSelect={setSelectedSentId}
          selectedId={selectedSentId}
        />
      </div>
      <HandoverFooter>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">
          {canSend
            ? `${selected.size} ticket${selected.size === 1 ? "" : "s"} → ${selectedRecipient?.name ?? ""}`
            : "Select tickets and add a summary."}
        </p>
        {selectedSent?.status === "PENDING" ? (
          <CancelForm key={selectedSent.id} label="Cancel" row={selectedSent} />
        ) : null}
        <PendingButton
          disabled={!canSend}
          form={CREATE_FORM_ID}
          pending={pending}
          pendingLabel="Sending handover…"
        >
          Send for acknowledgment
        </PendingButton>
        <ActionFeedback state={state} />
      </HandoverFooter>
    </>
  );
}

function SentRail({
  handovers,
  onSelect,
  selectedId,
}: {
  handovers: HandoverRow[];
  onSelect: (id: string) => void;
  selectedId: string;
}) {
  return (
    <aside className="flex min-h-0 w-[22.5rem] max-w-full flex-col overflow-hidden max-xl:max-h-48 max-xl:w-full">
      <div className="shrink-0 border-b border-border px-3 py-2">
        <h3 className="text-sm font-semibold">Sent</h3>
        <p className="text-[11px] text-muted">Acknowledgment status</p>
      </div>
      <div
        aria-label="Sent handovers"
        className="min-h-0 flex-1 overflow-y-auto"
        role="listbox"
      >
        {handovers.length === 0 ? (
          <EmptyState body="Your submitted batches will appear here." title="Nothing sent yet" />
        ) : (
          handovers.map((row) => {
            const selected = row.id === selectedId;
            return (
              <div
                aria-selected={selected}
                className={`cursor-pointer border-b border-border px-3 py-2.5 ${
                  selected ? selectedFill : "hover:bg-accent/[0.04]"
                }`}
                key={row.id}
                onClick={() => onSelect(row.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(row.id);
                  }
                }}
                role="option"
                tabIndex={0}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">To {row.toUser.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatDateTime(row.createdAt)} · {row.tickets.length} ticket
                      {row.tickets.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <StatusBadge status={row.status} />
                </div>
                {selected ? (
                  <div
                    className="mt-2 flex flex-wrap gap-x-3 gap-y-1"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {row.tickets.map((ticket) => (
                      <TicketNumberLink key={ticket.id} ticket={ticket} />
                    ))}
                  </div>
                ) : null}
                {selected && row.declineReason ? (
                  <p className="mt-2 rounded-md bg-danger/10 px-2 py-1 text-xs text-danger">
                    Declined: {row.declineReason}
                  </p>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

function IncomingBoard({ incoming }: { incoming: HandoverRow[] }) {
  const [selectedId, setSelectedId] = useState(incoming[0]?.id ?? "");
  const selected = incoming.find((row) => row.id === selectedId) ?? null;
  const [acceptState, acceptAction, acceptPending] = useActionState(
    acceptHandoverAction,
    emptyState,
  );
  const [declineState, declineAction, declinePending] = useActionState(
    declineHandoverAction,
    emptyState,
  );

  return (
    <>
      <div className="grid min-h-0 flex-1 overflow-y-auto xl:grid-cols-[18rem_minmax(0,1fr)] xl:overflow-hidden">
        <aside
          aria-label="Incoming handovers"
          className="min-h-0 w-[18rem] max-w-full overflow-y-auto border-b border-border xl:border-b-0 xl:border-r max-xl:max-h-48 max-xl:w-full"
          role="listbox"
        >
          {incoming.length === 0 ? (
            <EmptyState
              body="New batches appear here when an outgoing executive sends work to you."
              title="No handovers are waiting"
            />
          ) : (
            incoming.map((row) => {
              const active = row.id === selectedId;
              return (
                <div
                  aria-selected={active}
                  className={`cursor-pointer border-b border-border px-3 py-2.5 ${
                    active ? selectedFill : "hover:bg-accent/[0.04]"
                  }`}
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(row.id);
                    }
                  }}
                  role="option"
                  tabIndex={0}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        From {row.fromUser.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {row.shiftName} · {formatWorkDate(row.workDate)} · {row.tickets.length}{" "}
                        ticket{row.tickets.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <StatusBadge status={row.status} />
                  </div>
                </div>
              );
            })
          )}
        </aside>
        <section className="min-h-0 overflow-y-auto px-4 py-3 max-xl:min-h-[28rem]">
          {selected ? (
            <IncomingDetail row={selected} />
          ) : incoming.length > 0 ? (
            <p className="text-sm text-muted">Select a batch to review.</p>
          ) : null}
        </section>
      </div>
      <HandoverFooter>
        {selected ? (
          <>
            <form action={acceptAction}>
              <input name="handoverId" type="hidden" value={selected.id} />
              <PendingButton pending={acceptPending} pendingLabel="Accepting…">
                Accept handover
              </PendingButton>
            </form>
            <form action={declineAction} className="flex min-w-0 flex-1 items-center gap-2">
              <input name="handoverId" type="hidden" value={selected.id} />
              <label className="sr-only" htmlFor={`reason-${selected.id}`}>
                Reason for declining
              </label>
              <input
                className={fieldClass}
                id={`reason-${selected.id}`}
                name="reason"
                placeholder="Reason for declining"
                required
              />
              <PendingButton className="ui-btn px-3 py-2" pending={declinePending} pendingLabel="Declining…">
                Decline
              </PendingButton>
            </form>
            <ActionFeedback state={acceptState} />
            <ActionFeedback state={declineState} />
          </>
        ) : (
          <p className="text-xs text-muted">Select a batch to accept or decline.</p>
        )}
      </HandoverFooter>
    </>
  );
}

function IncomingDetail({ row }: { row: HandoverRow }) {
  const blocks = summaryBlocks(row.summary);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">From {row.fromUser.name}</h3>
          <p className="mt-0.5 text-[11px] text-muted">
            {row.shiftName} · {formatWorkDate(row.workDate)} · {row.tickets.length} ticket
            {row.tickets.length === 1 ? "" : "s"}
          </p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <div className="mt-3 space-y-2">
        {blocks.map((block) => (
          <div key={`${block.label}-${block.body.slice(0, 24)}`}>
            {block.label ? (
              <p className="text-[11px] font-medium tracking-wide text-muted">{block.label}</p>
            ) : null}
            <p className="whitespace-pre-wrap text-sm leading-5 text-text-primary">{block.body}</p>
          </div>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-border">
        {row.tickets.map((ticket) => (
          <li className="px-1 py-2" key={ticket.id}>
            <TicketChromeRow ticket={ticket} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdminHandovers({
  autoReturns,
  handovers,
}: {
  autoReturns: AutoReturnRow[];
  handovers: HandoverRow[];
}) {
  const firstPending = handovers.find((row) => row.status === "PENDING");
  const [selectedId, setSelectedId] = useState(
    firstPending?.id ?? handovers[0]?.id ?? "",
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const selected = handovers.find((row) => row.id === selectedId) ?? null;

  function selectAndToggle(id: string) {
    setSelectedId(id);
    setExpandedId((current) => (current === id ? null : id));
  }

  return (
    <section className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
      <HandoverToolbar admin count={`${handovers.length} today`} />
      {autoReturns.length > 0 ? (
        <section
          aria-label="Auto-signed off tickets"
          className="border-b border-border px-4 py-3"
        >
          <h3 className="ui-kicker">Returned after auto sign-off</h3>
          <ul className="mt-1.5 space-y-1">
            {autoReturns.map((row) => (
              <li className="text-sm" key={row.id}>
                <Link
                  className="font-mono text-accent hover:underline"
                  href={`/workspace/tickets/${row.ticketId}`}
                >
                  {row.ticketNumber}
                </Link>
                <span className="text-muted">
                  {" "}
                  · {row.releasedByName} ·{" "}
                  {new Date(row.createdAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Dhaka",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {handovers.length === 0 ? (
          <EmptyState
            body="Pending, accepted, and declined batches for today appear here."
            title="No handovers today"
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-surface text-[11px] font-medium tracking-wide text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">From → To</th>
                <th className="px-4 py-2 font-medium">Shift</th>
                <th className="px-4 py-2 font-medium">Tickets</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Sent</th>
              </tr>
            </thead>
            <tbody>
              {handovers.map((row) => {
                const active = row.id === selectedId;
                const open = row.id === expandedId;
                const ticketPanelId = `handover-tickets-${row.id}`;
                const toggleLabel = open ? "Hide tickets" : "Show tickets";
                return (
                  <Fragment key={row.id}>
                    <tr
                      aria-selected={active}
                      className={`cursor-pointer ${
                        open
                          ? "bg-accent/[0.06]"
                          : active
                            ? "bg-accent/[0.04]"
                            : "hover:bg-accent/[0.04]"
                      } ${open ? "" : "border-b border-border"}`}
                      onClick={() => selectAndToggle(row.id)}
                    >
                      <td className="px-4 py-2.5 font-medium">
                        <span className="flex items-center gap-2">
                          <button
                            aria-controls={ticketPanelId}
                            aria-expanded={open}
                            aria-label={toggleLabel}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-hover-fill hover:text-text-primary"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectAndToggle(row.id);
                            }}
                            title={toggleLabel}
                            type="button"
                          >
                            <ChevronDown
                              aria-hidden
                              className={`transition-transform ${open ? "rotate-180" : ""}`}
                              size={14}
                              strokeWidth={2}
                            />
                          </button>
                          <span className="min-w-0 truncate">
                            {row.fromUser.name} → {row.toUser.name}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        {row.shiftName} · {formatWorkDate(row.workDate)}
                      </td>
                      <td className="px-4 py-2.5 text-muted">{row.tickets.length}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-4 py-2.5 text-muted">{formatDateTime(row.createdAt)}</td>
                    </tr>
                    {open ? (
                      <tr className="border-b border-border bg-background/55">
                        <td className="px-4 py-2.5 pl-12" colSpan={5} id={ticketPanelId}>
                          {row.tickets.length === 0 ? (
                            <p className="text-sm text-muted">No tickets in this handover.</p>
                          ) : (
                            <ul className="divide-y divide-border/70 rounded-md border border-border bg-surface">
                              {row.tickets.map((ticket) => (
                                <li className="px-3 py-2" key={ticket.id}>
                                  <TicketChromeRow ticket={ticket} />
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <HandoverFooter>
        {selected?.status === "PENDING" ? (
          <CancelForm key={selected.id} label="Cancel stuck handover" row={selected} />
        ) : (
          <p className="text-xs text-muted">Select a pending batch.</p>
        )}
      </HandoverFooter>
    </section>
  );
}

function CancelForm({ label, row }: { label: string; row: HandoverRow }) {
  const [state, action, pending] = useActionState(cancelHandoverAction, emptyState);
  return (
    <form action={action}>
      <input name="handoverId" type="hidden" value={row.id} />
      <PendingButton className="ui-btn px-3 py-1.5 text-xs" pending={pending} pendingLabel="Cancelling…">
        {label}
      </PendingButton>
      <ActionFeedback state={state} />
    </form>
  );
}

function HandoverFooter({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-label="Handover actions"
      className="flex flex-wrap items-center gap-3 border-t border-border bg-background/35 px-4 py-2 shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)]"
      role="region"
    >
      {children}
    </div>
  );
}

function TicketChromeRow({ ticket }: { ticket: TicketRow }) {
  const tab = ticketTabFromRow(ticket);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
      <TicketOpenLink
        className="inline-flex shrink-0 items-center rounded-md bg-accent/12 px-1.5 py-0.5 font-mono text-[12px] font-bold tracking-tight text-accent hover:bg-accent/18 hover:underline"
        tab={tab}
        title={`Open ${ticketNumberLabel(ticket.number)}`}
      >
        {ticketNumberLabel(ticket.number)}
      </TicketOpenLink>
      <span className="min-w-0 flex-1 truncate text-text-primary">{ticket.subject}</span>
      <TicketChromeBadge className={statusBadgeTone(ticket.status)}>
        {statusLabel(ticket.status)}
      </TicketChromeBadge>
      <span
        className={`inline-flex shrink-0 items-center rounded-full px-2 py-px text-[10px] font-semibold uppercase tracking-wide ${priorityBadgeTone(ticket.priority)}`}
      >
        {priorityLabel(ticket.priority)}
      </span>
      {ticket.clientDueAt ? (
        <span className="hidden shrink-0 text-[11px] text-muted lg:inline">
          Due {formatDateTime(ticket.clientDueAt)}
        </span>
      ) : null}
    </span>
  );
}

function TicketNumberLink({ ticket }: { ticket: TicketRow }) {
  return (
    <TicketOpenLink
      className="font-mono text-[12px] font-semibold text-accent hover:underline"
      tab={ticketTabFromRow(ticket)}
      title={`Open ${ticketNumberLabel(ticket.number)}`}
    >
      {ticketNumberLabel(ticket.number)}
    </TicketOpenLink>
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
  return (
    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${tone}`}>
      {label}
    </span>
  );
}

function EmptyState({ body, title }: { body: string; title: string }) {
  return (
    <div className="px-4 py-6">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-lg text-sm text-muted">{body}</p>
    </div>
  );
}

function ActionFeedback({ state }: { state: HandoverActionState }) {
  return (
    <>
      <FormError message={state.error} />
      <p aria-live="polite" className="text-sm text-success">
        {state.success ?? ""}
      </p>
    </>
  );
}

function summaryBlocks(summary: string): Array<{ label: string; body: string }> {
  return summary
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const newline = block.indexOf("\n");
      if (newline === -1) {
        return { label: "", body: block };
      }
      const first = block.slice(0, newline);
      if (first.endsWith(":")) {
        return { label: first.slice(0, -1), body: block.slice(newline + 1).trim() };
      }
      return { label: "", body: block };
    });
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
