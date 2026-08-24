import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Clock3,
  LoaderCircle,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { AppRole } from "../../lib/auth/authorization";
import type { TicketListView } from "../../lib/tickets/server/ticket-service";
import { SupportDeskBoard } from "./support-desk-board";
import { DeskRefresh } from "./desk-refresh";
import { TicketTable, type TicketRow } from "./ticket-table";
import { PageHeader } from "./page-header";
import { PersonName, PresenceLabel } from "./presence-mark";

export type DeskMailboxFacet = "all" | "client" | "portal";

export type DeskQuery = {
  mailbox: DeskMailboxFacet;
  view: TicketListView;
  work: boolean;
  layout?: "table" | "board";
  search?: string;
  status?: string;
};

const STATUS_TABS: Array<{ label: string; value: string }> = [
  { label: "All", value: "" },
  { label: "New", value: "NEW" },
  { label: "Open", value: "OPEN" },
  { label: "In Progress", value: "IN_PROGRESS" },
  { label: "Pending", value: "PENDING_CUSTOMER" },
  { label: "On Hold", value: "ON_HOLD" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Closed", value: "CLOSED" },
];

export function SupportDeskView({
  agents,
  counts,
  pinnedNotices,
  query,
  role,
  rows,
}: {
  agents: Array<{
    id: string;
    name: string;
    employeeId: string;
    assignedCount: number;
  }>;
  counts: {
    open: number;
    inProgress: number;
    resolved: number;
    breached: number;
    dueSoon: number;
  };
  pinnedNotices: Array<{ id: string; title: string; body: string }>;
  query: DeskQuery;
  role: AppRole;
  rows: TicketRow[];
}) {
  const emptyMessage = emptyCopy(query);

  return (
    <section>
      <DeskRefresh />
      <PageHeader
        kicker="Workspace"
        subtitle="Triage, assign, and work email as tickets"
        title="Support Desk"
      />
      {pinnedNotices.length > 0 ? (
        <div className="mb-4 space-y-2" aria-label="Pinned notices">
          {pinnedNotices.map((notice) => (
            <aside className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-3" key={notice.id}>
              <h2 className="text-sm font-semibold text-accent">{notice.title}</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{notice.body}</p>
            </aside>
          ))}
        </div>
      ) : null}
      <div className="mb-3 flex flex-wrap gap-1">
        <FacetLink current={query} facet="all" label="All mailboxes" />
        <FacetLink current={query} facet="client" label="Client mail" />
        <FacetLink current={query} facet="portal" label="Portal mail" />
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {role === "ADMIN" ? (
          <>
            <ViewLink current={query} label="All" view="all" />
            <ViewLink current={query} label="Unassigned" view="unassigned" />
            <ViewLink current={query} label="Mine" view="mine" />
          </>
        ) : (
          <>
            <ViewLink current={query} label="Mine" view="mine" />
            <ViewLink current={query} label="Unassigned" view="unassigned" />
          </>
        )}
        <WorkLink current={query} label="Work" work />
        <WorkLink current={query} label="Noise" work={false} />
        <LayoutLink current={query} label="Table" layout="table" />
        <LayoutLink current={query} label="Board" layout="board" />
        {role === "ADMIN" && query.view === "unassigned" ? (
          <Link
            className="ui-btn px-2.5 py-1 text-[13px]"
            href="/workspace/assignment"
          >
            Open Assignment
          </Link>
        ) : null}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={<CircleDot size={16} strokeWidth={1.75} />}
          label="Open"
          tone="accent"
          value={counts.open}
        />
        <StatCard
          icon={<LoaderCircle size={16} strokeWidth={1.75} />}
          label="In Progress"
          tone="warning"
          value={counts.inProgress}
        />
        <StatCard
          icon={<CheckCircle2 size={16} strokeWidth={1.75} />}
          label="Resolved"
          tone="success"
          value={counts.resolved}
        />
        <StatCard
          icon={<AlertTriangle size={16} strokeWidth={1.75} />}
          label="SLA Breached"
          tone="danger"
          value={counts.breached}
        />
        <StatCard
          icon={<Clock3 size={16} strokeWidth={1.75} />}
          label="Client due soon"
          tone="danger"
          value={counts.dueSoon}
        />
      </div>
      {role === "ADMIN" && query.view === "unassigned" ? (
        <div className="mb-4 grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
          <div className="ui-panel p-4">
            <h2 className="mb-4 text-sm font-semibold">Agent availability</h2>
            {agents.length === 0 ? (
              <p className="text-sm text-muted">
                No active CS Executives are available.
              </p>
            ) : (
              <ul className="space-y-3">
                {agents.map((agent) => (
                  <li
                    className="flex items-center justify-between rounded-xl bg-white/[0.03] px-4 py-3"
                    key={agent.id}
                  >
                    <div className="min-w-0">
                      <PersonName
                        className="font-medium text-text-primary"
                        name={agent.name}
                        userId={agent.id}
                      />
                      <p className="text-xs text-muted">{agent.employeeId}</p>
                      <PresenceLabel
                        className="block text-[11px] text-muted"
                        fallback="Offline"
                        userId={agent.id}
                      />
                    </div>
                    <p className="text-sm text-muted">
                      {agent.assignedCount} assigned
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ui-panel p-4">
            <h2 className="mb-4 text-sm font-semibold">Unassigned tickets</h2>
            {rows.length === 0 ? (
              <p className="text-sm text-muted">{emptyMessage}</p>
            ) : (
              <ul className="space-y-4">
                {rows.map((ticket) => (
                  <li className="rounded-xl bg-white/[0.03] p-4" key={ticket.id}>
                    <Link
                      className="font-mono text-xs text-accent hover:underline"
                      href={`/workspace/tickets/${ticket.id}`}
                    >
                      {ticket.number}
                    </Link>
                    <p className="mt-1 font-medium">{ticket.subject}</p>
                    <p className="mt-1 text-xs text-muted">{ticket.mailboxLabel}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="ui-panel">
          <TicketFilters query={query} />
          {query.layout === "board" ? (
            <div className="p-3">
              <SupportDeskBoard rows={rows} />
            </div>
          ) : (
            <TicketTable
              emptyMessage={emptyMessage}
              framed={false}
              rows={rows}
              showTake={role === "CS_EXECUTIVE" && query.view === "unassigned"}
            />
          )}
        </div>
      )}
    </section>
  );
}

function emptyCopy(query: DeskQuery): string {
  if (!query.work) {
    return "No noise in this mailbox";
  }
  if (query.mailbox === "client") {
    return "No Client mail tickets yet";
  }
  if (query.mailbox === "portal") {
    return "No Portal mail tickets yet";
  }
  return "New customer emails will appear here after the mailbox is connected.";
}

function deskHref(query: DeskQuery, patch: Partial<DeskQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.mailbox !== "all") {
    params.set("mailbox", next.mailbox);
  }
  if (next.view !== "all") {
    params.set("view", next.view);
  }
  if (!next.work) {
    params.set("work", "0");
  }
  if (next.search) {
    params.set("q", next.search);
  }
  if (next.status) {
    params.set("status", next.status);
  }
  if (next.layout === "board") {
    params.set("layout", "board");
  }
  const encoded = params.toString();
  return encoded
    ? `/workspace/support-desk?${encoded}`
    : "/workspace/support-desk";
}

function FacetLink({
  current,
  facet,
  label,
}: {
  current: DeskQuery;
  facet: DeskMailboxFacet;
  label: string;
}) {
  const active = current.mailbox === facet;
  return (
    <Link
      className={`rounded-md px-2.5 py-1 text-[13px] transition ${
        active
          ? "bg-accent/15 font-medium text-accent"
          : "text-muted hover:bg-white/[0.04] hover:text-text-primary"
      }`}
      href={deskHref(current, { mailbox: facet })}
    >
      {label}
    </Link>
  );
}

function ViewLink({
  current,
  label,
  view,
}: {
  current: DeskQuery;
  label: string;
  view: TicketListView;
}) {
  const active = current.view === view;
  return (
    <Link
      className={`rounded-md px-2.5 py-1 text-[13px] transition ${
        active
          ? "bg-accent/15 font-medium text-accent"
          : "text-muted hover:bg-white/[0.04] hover:text-text-primary"
      }`}
      href={deskHref(current, { view })}
    >
      {label}
    </Link>
  );
}

function WorkLink({
  current,
  label,
  work,
}: {
  current: DeskQuery;
  label: string;
  work: boolean;
}) {
  const active = current.work === work;
  return (
    <Link
      className={`rounded-md px-2.5 py-1 text-[13px] transition ${
        active
          ? "bg-accent/15 font-medium text-accent"
          : "text-muted hover:bg-white/[0.04] hover:text-text-primary"
      }`}
      href={deskHref(current, { work })}
    >
      {label}
    </Link>
  );
}

function LayoutLink({
  current,
  label,
  layout,
}: {
  current: DeskQuery;
  label: string;
  layout: "table" | "board";
}) {
  const active = (current.layout ?? "table") === layout;
  return (
    <Link
      className={`rounded-md px-2.5 py-1 text-[13px] transition ${
        active
          ? "bg-accent/15 font-medium text-accent"
          : "text-muted hover:bg-white/[0.04] hover:text-text-primary"
      }`}
      href={deskHref(current, { layout })}
    >
      {label}
    </Link>
  );
}

function TicketFilters({ query }: { query: DeskQuery }) {
  const active = query.status ?? "";
  return (
    <div className="flex flex-col gap-2.5 border-b border-border px-3 py-2.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap gap-0.5">
        {STATUS_TABS.map((tab) => (
          <Link
            className={`rounded-md px-2.5 py-1 text-[13px] transition ${
              active === tab.value
                ? "bg-accent/15 font-medium text-accent"
                : "text-muted hover:bg-white/[0.04] hover:text-text-primary"
            }`}
            href={deskHref(query, { status: tab.value || undefined })}
            key={tab.label}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <form
        action="/workspace/support-desk"
        className="flex min-w-0 flex-1 flex-wrap gap-2 lg:max-w-md lg:justify-end"
      >
        {query.mailbox !== "all" ? (
          <input name="mailbox" type="hidden" value={query.mailbox} />
        ) : null}
        {query.view !== "all" ? (
          <input name="view" type="hidden" value={query.view} />
        ) : null}
        {query.work ? null : <input name="work" type="hidden" value="0" />}
        {query.layout === "board" ? (
          <input name="layout" type="hidden" value="board" />
        ) : null}
        {active ? <input name="status" type="hidden" value={active} /> : null}
        <input
          aria-label="Search tickets"
          className="ui-field min-w-48 flex-1 px-2.5 py-1.5 text-[13px]"
          defaultValue={query.search}
          name="q"
          placeholder="Search number, subject, or email"
        />
        <button className="ui-btn px-2.5" type="submit">
          Apply
        </button>
      </form>
    </div>
  );
}

function StatCard({
  icon,
  label,
  tone,
  value,
}: {
  icon: ReactNode;
  label: string;
  tone: "accent" | "warning" | "success" | "danger";
  value: number;
}) {
  const iconTone = {
    accent: "bg-accent/15 text-accent",
    warning: "bg-warning/15 text-warning",
    success: "bg-success/15 text-success",
    danger: "bg-danger/15 text-danger",
  }[tone];

  return (
    <div className="ui-panel flex items-center gap-3 px-3.5 py-3">
      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${iconTone}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
        <p className="mt-0.5 text-[13px] text-muted">{label}</p>
      </div>
    </div>
  );
}
