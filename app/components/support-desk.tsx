import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Clock3,
  Columns3,
  Inbox,
  LayoutList,
  Mail,
  PauseCircle,
  Search,
  Sparkles,
  UserRoundCheck,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { AppRole } from "../../lib/auth/authorization";
import type {
  DeskCounters,
  DeskOps,
  DeskSummary,
  DeskUpdate,
} from "../../lib/tickets/server/dashboard";
import type { TicketListView } from "../../lib/tickets/server/ticket-service";
import { DeskOpsStrip } from "./desk-ops-strip";
import { DeskRefresh } from "./desk-refresh";
import {
  DeskTicketGroups,
  type DeskAgentOption,
} from "./desk-ticket-groups";
import { DeskUpdatesFeed } from "./desk-updates-feed";
import { PageHeader } from "./page-header";
import { PersonName, PresenceLabel } from "./presence-mark";
import { SupportDeskBoard } from "./support-desk-board";
import type { TicketRow } from "./ticket-table";

export type DeskMailboxFacet = "all" | "client" | "portal";

export type DeskQuery = {
  mailbox: DeskMailboxFacet;
  view: TicketListView;
  work: boolean;
  layout?: "table" | "board";
  search?: string;
  status?: string;
};

const STATUS_TABS = [
  ["All", ""],
  ["New", "NEW"],
  ["Open", "OPEN"],
  ["Pending", "PENDING_CUSTOMER"],
  ["On hold", "ON_HOLD"],
  ["Solved", "RESOLVED"],
  ["Closed", "CLOSED"],
] as const;

export function SupportDeskView({
  agents,
  counters,
  ops,
  query,
  role,
  rows,
  summary,
  updates,
  viewerId,
}: {
  agents: Array<DeskAgentOption & { assignedCount: number }>;
  counters: DeskCounters;
  ops: DeskOps;
  query: DeskQuery;
  role: AppRole;
  rows: TicketRow[];
  summary: DeskSummary;
  updates: DeskUpdate[];
  viewerId: string;
}) {
  const emptyMessage = emptyCopy(query);
  const showAssignmentPeek = role === "ADMIN" && query.view === "unassigned";
  const isBoard = query.layout === "board";

  return (
    <section className="flex min-h-0 flex-1 flex-col pb-6">
      <DeskRefresh />
      <PageHeader
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 items-center gap-2 rounded-lg border border-success/20 bg-success/[0.07] px-3 text-xs font-medium text-success">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-40" />
                <span className="relative inline-flex size-2 rounded-full bg-success" />
              </span>
              Live queue
            </span>
            {role === "ADMIN" ? (
              <Link className="ui-btn ui-btn-primary h-9" href="/workspace/assignment">
                <UsersRound aria-hidden size={15} /> Assignment
              </Link>
            ) : null}
          </div>
        }
        kicker="Workspace"
        subtitle="Triage incoming requests, protect SLAs, and keep every client moving."
        title="Support Desk"
      />

      <DeskOpsStrip ops={ops} role={role} />

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <StatCard icon={<CircleDot size={17} />} label="Open" sublabel="New and open" tone="accent" value={counters.open} />
        <StatCard icon={<PauseCircle size={17} />} label="Pending" sublabel="Waiting on customer or on hold" tone="warning" value={counters.pending} />
        <StatCard icon={<CheckCircle2 size={17} />} label="Solved" sublabel="Resolved and closed" tone="success" value={counters.solved} />
      </div>

      <div aria-label="Tickets requiring attention" className="mb-4 flex flex-wrap gap-2">
        <SummaryChip
          href={deskHref(query, { view: "unassigned", status: undefined })}
          label="Unassigned"
          tone={summary.unassigned > 0 ? "warning" : "muted"}
          value={summary.unassigned}
        />
        <SummaryChip
          href={deskHref(query, { status: undefined })}
          label="Needs first response"
          tone={summary.needsFirstResponse > 0 ? "warning" : "muted"}
          value={summary.needsFirstResponse}
        />
        <SummaryChip
          href={deskHref(query, { status: undefined })}
          icon={<AlertTriangle aria-hidden size={13} />}
          label="SLA breached"
          tone={summary.slaBreached > 0 ? "danger" : "muted"}
          value={summary.slaBreached}
        />
        <SummaryChip
          href={deskHref(query, { status: undefined })}
          icon={<Clock3 aria-hidden size={13} />}
          label="Due in 2 hours"
          tone={summary.dueSoon > 0 ? "danger" : "muted"}
          value={summary.dueSoon}
        />
      </div>

      <div className="ui-panel mb-4 overflow-hidden">
        <div className="grid gap-4 p-3 sm:p-4 xl:grid-cols-[1fr_auto] xl:items-end">
          <div className="grid gap-4 md:grid-cols-3">
            <ControlGroup label="Mailbox">
              <FacetLink current={query} facet="all" icon={<Inbox size={14} />} label="All" />
              <FacetLink current={query} facet="client" icon={<Mail size={14} />} label="Client" />
              <FacetLink current={query} facet="portal" icon={<Sparkles size={14} />} label="Portal" />
            </ControlGroup>
            <ControlGroup label="Ownership">
              {role === "ADMIN" ? (
                <>
                  <ViewLink current={query} label="Everyone" view="all" />
                  <ViewLink current={query} label="Unassigned" view="unassigned" />
                  <ViewLink current={query} label="Mine" view="mine" />
                </>
              ) : (
                <>
                  <ViewLink current={query} label="My queue" view="mine" />
                  <ViewLink current={query} label="Available" view="unassigned" />
                </>
              )}
            </ControlGroup>
            <ControlGroup label="Queue">
              <WorkLink current={query} label="Actionable" work />
              <WorkLink current={query} label="Noise" work={false} />
            </ControlGroup>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3 xl:border-0 xl:pt-0">
            <span className="text-xs text-muted xl:hidden">View as</span>
            <div className="flex rounded-lg border border-border bg-background/45 p-1">
              <LayoutLink current={query} icon={<LayoutList size={14} />} label="List" layout="table" />
              <LayoutLink current={query} icon={<Columns3 size={14} />} label="Board" layout="board" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="ui-panel flex min-h-0 min-w-0 flex-col overflow-hidden">
          <TicketFilters query={query} resultCount={rows.length} />
          {isBoard ? (
            <div className="min-h-0 flex-1 overflow-auto bg-background/25 p-3 sm:p-4"><SupportDeskBoard rows={rows} /></div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <DeskTicketGroups
                agents={agents}
                emptyMessage={emptyMessage}
                role={role}
                rows={rows}
                showTake={query.view === "unassigned"}
                viewerId={viewerId}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-20 xl:h-fit">
          {showAssignmentPeek ? (
            <aside className="ui-panel overflow-hidden">
              <div className="border-b border-border bg-accent/[0.04] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div><p className="ui-kicker">Team pulse</p><h2 className="mt-1 text-sm font-semibold">Agent workload</h2></div>
                  <span className="grid size-8 place-items-center rounded-lg bg-accent/10 text-accent"><UserRoundCheck aria-hidden size={16} /></span>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted">Use Assignment to route work to an available executive.</p>
              </div>
              {agents.length === 0 ? (
                <p className="px-4 py-5 text-sm text-muted">No active CS Executives are available.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {agents.map((agent) => (
                    <li className="flex items-center justify-between gap-3 px-4 py-3" key={agent.id}>
                      <div className="min-w-0">
                        <PersonName className="block truncate text-sm font-medium" name={agent.name} userId={agent.id} />
                        <PresenceLabel className="mt-0.5 block text-[11px] text-muted" fallback={agent.employeeId} userId={agent.id} />
                      </div>
                      <span className="shrink-0 rounded-full bg-hover-fill px-2 py-1 text-[11px] font-semibold text-muted">{agent.assignedCount} active</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-border p-3">
                <Link className="ui-btn ui-btn-primary w-full" href="/workspace/assignment">Open Assignment</Link>
              </div>
            </aside>
          ) : null}

          <DeskUpdatesFeed updates={updates} />
        </div>
      </div>
    </section>
  );
}

function ControlGroup({ children, label }: { children: ReactNode; label: string }) {
  return <div className="min-w-0"><p className="mb-1.5 px-1 text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</p><div className="flex flex-wrap gap-1">{children}</div></div>;
}

function emptyCopy(query: DeskQuery): string {
  if (query.search || query.status) return "Try clearing a filter or using a broader search.";
  if (!query.work) return "No noise in this mailbox. Your queue is clean.";
  if (query.mailbox === "client") return "No client mail needs attention right now.";
  if (query.mailbox === "portal") return "No portal mail needs attention right now.";
  return "New customer emails will appear here after the mailbox is connected.";
}

function deskHref(query: DeskQuery, patch: Partial<DeskQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.mailbox !== "all") params.set("mailbox", next.mailbox);
  if (next.view !== "all") params.set("view", next.view);
  if (!next.work) params.set("work", "0");
  if (next.search) params.set("q", next.search);
  if (next.status) params.set("status", next.status);
  if (next.layout === "board") params.set("layout", "board");
  const encoded = params.toString();
  return encoded ? `/workspace/support-desk?${encoded}` : "/workspace/support-desk";
}

function SegmentedLink({ active, children, href }: { active: boolean; children: ReactNode; href: string }) {
  return (
    <Link aria-current={active ? "page" : undefined} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${active ? "bg-accent/12 text-accent shadow-[inset_0_0_0_1px_rgb(59_130_246_/_0.18)]" : "text-muted hover:bg-hover-fill hover:text-text-primary"}`} href={href}>
      {children}
    </Link>
  );
}

function FacetLink({ current, facet, icon, label }: { current: DeskQuery; facet: DeskMailboxFacet; icon: ReactNode; label: string }) {
  return <SegmentedLink active={current.mailbox === facet} href={deskHref(current, { mailbox: facet })}>{icon}{label}</SegmentedLink>;
}

function ViewLink({ current, label, view }: { current: DeskQuery; label: string; view: TicketListView }) {
  return <SegmentedLink active={current.view === view} href={deskHref(current, { view })}>{label}</SegmentedLink>;
}

function WorkLink({ current, label, work }: { current: DeskQuery; label: string; work: boolean }) {
  return <SegmentedLink active={current.work === work} href={deskHref(current, { work })}>{label}</SegmentedLink>;
}

function LayoutLink({ current, icon, label, layout }: { current: DeskQuery; icon: ReactNode; label: string; layout: "table" | "board" }) {
  const active = (current.layout ?? "table") === layout;
  return <SegmentedLink active={active} href={deskHref(current, { layout })}>{icon}<span className="hidden sm:inline">{label}</span></SegmentedLink>;
}

function TicketFilters({ query, resultCount }: { query: DeskQuery; resultCount: number }) {
  const active = query.status ?? "";
  const hasFilters = Boolean(query.search || query.status);
  return (
    <div className="border-b border-border">
      <div className="flex flex-col gap-3 px-3 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2"><h2 className="text-sm font-semibold">Ticket queue</h2><span className="rounded-full bg-hover-fill px-2 py-0.5 text-[11px] font-semibold text-muted">{resultCount} shown</span></div>
          <p className="mt-0.5 text-xs text-muted">Open a ticket to review the conversation and take action.</p>
        </div>
        <form action="/workspace/support-desk" className="flex min-w-0 flex-1 gap-2 lg:max-w-md lg:justify-end">
          {query.mailbox !== "all" ? <input name="mailbox" type="hidden" value={query.mailbox} /> : null}
          {query.view !== "all" ? <input name="view" type="hidden" value={query.view} /> : null}
          {query.work ? null : <input name="work" type="hidden" value="0" />}
          {query.layout === "board" ? <input name="layout" type="hidden" value="board" /> : null}
          {active ? <input name="status" type="hidden" value={active} /> : null}
          <label className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={14} />
            <span className="sr-only">Search tickets</span>
            <input className="ui-field h-9 w-full pr-3 pl-9" defaultValue={query.search} name="q" placeholder="Search ticket, subject, or email…" />
          </label>
          <button className="ui-btn h-9" type="submit">Search</button>
          {hasFilters ? <Link aria-label="Clear search and status filters" className="ui-icon-btn h-9 w-9 shrink-0" href={deskHref(query, { search: undefined, status: undefined })} title="Clear filters"><X aria-hidden size={15} /></Link> : null}
        </form>
      </div>
      <nav aria-label="Ticket status" className="flex gap-1 overflow-x-auto px-3 pb-3 sm:px-4">
        {STATUS_TABS.map(([label, value]) => (
          <Link aria-current={active === value ? "page" : undefined} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${active === value ? "border-accent/25 bg-accent/12 text-accent" : "border-transparent text-muted hover:border-border hover:bg-hover-fill hover:text-text-primary"}`} href={deskHref(query, { status: value || undefined })} key={label}>{label}</Link>
        ))}
      </nav>
    </div>
  );
}

function SummaryChip({
  href,
  icon,
  label,
  tone,
  value,
}: {
  href: string;
  icon?: ReactNode;
  label: string;
  tone: "warning" | "danger" | "muted";
  value: number;
}) {
  const toneClass = {
    warning: "border-warning/25 bg-warning/[0.07] text-warning",
    danger: "border-danger/30 bg-danger/[0.07] text-danger",
    muted: "border-border bg-white/[0.03] text-muted",
  }[tone];
  return (
    <Link
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:brightness-125 ${toneClass}`}
      href={href}
    >
      {icon}
      {label}
      <span className="font-semibold tabular-nums">{value}</span>
    </Link>
  );
}

function StatCard({ icon, label, sublabel, tone, value }: { icon: ReactNode; label: string; sublabel: string; tone: "accent" | "warning" | "success"; value: number }) {
  const iconTone = { accent: "bg-accent/12 text-accent", warning: "bg-warning/12 text-warning", success: "bg-success/12 text-success" }[tone];
  return (
    <div className="ui-panel relative overflow-hidden px-4 py-3.5">
      <div className="flex items-center gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${iconTone}`}>{icon}</span>
        <div className="min-w-0">
          <p className="text-xl font-semibold leading-none tracking-tight tabular-nums">{value}</p>
          <p className="mt-1.5 truncate text-xs font-medium text-text-primary">{label}</p>
          <p className="truncate text-[11px] text-muted">{sublabel}</p>
        </div>
      </div>
    </div>
  );
}
