import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  LoaderCircle,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TicketTable, type TicketRow } from "./ticket-table";
import { PriorityBadge, StatusBadge } from "./ticket-table";
import {
  AssignTicketForm,
  ApplyAiTriageForm,
  StatusForm,
  TriageForm,
} from "./ticket-forms";
import { TicketConversationWithPresence } from "./ticket-presence-banner";
import { TicketActivityPanel } from "./ticket-activity-panel";
import { AttachmentDownloadForm } from "./attachment-download";
import { PageHeader } from "./page-header";
import type { IntakeChannel, TicketCategory } from "../../lib/tickets/domain/category";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import type { TicketActivityItem } from "../../lib/tickets/server/ticket-activity";
import type { TemplateMergeContext } from "../../lib/tickets/domain/template-merge";
import { TicketGuidancePanel, type TicketGuidanceItem } from "./ticket-guidance-panel";

const STATUS_TABS: Array<{ label: string; value: string }> = [
  { label: "All", value: "" },
  { label: "New", value: "NEW" },
  { label: "Open", value: "OPEN" },
  { label: "In Progress", value: "IN_PROGRESS" },
  { label: "Pending", value: "PENDING_CUSTOMER" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Closed", value: "CLOSED" },
];

export function SupportDeskView({
  counts,
  rows,
  search,
  status,
}: {
  counts: { open: number; inProgress: number; resolved: number; breached: number };
  rows: TicketRow[];
  search?: string;
  status?: string;
}) {
  return (
    <section>
      <PageHeader
        kicker="Workspace"
        subtitle="Monitor and manage incoming support tickets"
        title="Support Desk"
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
      </div>
      <div className="ui-panel">
        <TicketFilters search={search} status={status} />
        <TicketTable
          emptyMessage="New customer emails will appear here after the mailbox is connected."
          framed={false}
          rows={rows}
        />
      </div>
    </section>
  );
}

export function AssignmentView({
  agents,
  unassigned,
}: {
  agents: Array<{
    id: string;
    name: string;
    employeeId: string;
    assignedCount: number;
  }>;
  unassigned: TicketRow[];
}) {
  return (
    <section>
      <PageHeader
        kicker="Workspace"
        subtitle="Assign open tickets to available agents"
        title="Assignment"
      />
      <div className="grid gap-5 xl:grid-cols-2">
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
                  <div>
                    <p className="font-medium">{agent.name}</p>
                    <p className="text-xs text-muted">{agent.employeeId}</p>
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
          {unassigned.length === 0 ? (
            <p className="text-sm text-muted">
              Every current ticket already has an owner.
            </p>
          ) : (
            <ul className="space-y-4">
              {unassigned.map((ticket) => (
                <li className="rounded-xl bg-white/[0.03] p-4" key={ticket.id}>
                  <p className="font-mono text-xs text-accent">{ticket.number}</p>
                  <p className="mt-1 font-medium">{ticket.subject}</p>
                  <AssignTicketForm
                    agents={agents}
                    ticketId={ticket.id}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export function TicketDetailView({
  activity,
  guidance,
  mergeContext,
  presence,
  related,
  templates,
  ticket,
}: {
  activity: TicketActivityItem[];
  guidance: TicketGuidanceItem[];
  mergeContext: TemplateMergeContext;
  presence: string[];
  related: Array<{ id: string; number: string; subject: string }>;
  templates: Array<{ id: string; title: string; body: string }>;
  ticket: {
    id: string;
    number: string;
    subject: string;
    customerEmail: string;
    status: TicketStatus;
    priority: TicketPriority;
    category: TicketCategory;
    intakeChannel: IntakeChannel;
    actionable: boolean;
    projectReference: string | null;
    clientDueAt: Date | null;
    clientDueLabel: string | null;
    mailboxAddress: string;
    messages: Array<{
      id: string;
      direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
      fromAddress: string;
      textBody: string;
      sentAt: Date;
    }>;
    statusEvents: Array<{ id: string; toStatus: TicketStatus; reason: string }>;
    attachments: Array<{
      id: string;
      fileName: string;
      scanStatus: string;
    }>;
    fileLinks: Array<{
      id: string;
      url: string;
      host: string;
      provider: string;
    }>;
    aiInsights: Array<{
      id: string;
      status: string;
      category: string | null;
      priority: TicketPriority | null;
      summary: string | null;
      suggestedReply: string | null;
    }>;
    firstRespondedAt: Date | null;
    client?: { id: string; internalName: string } | null;
  };
}) {
  const latestInsight = ticket.aiInsights[0];
  const clientDueDanger = isClientDueSoon(ticket.clientDueAt);
  return (
    <section className="space-y-6">
      <PageHeader subtitle={ticket.subject} title={ticket.number} />
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={ticket.status} />
        <PriorityBadge priority={ticket.priority} />
        <span className="text-sm text-muted">{ticket.customerEmail}</span>
        {ticket.client ? (
          <Link
            className="text-sm text-accent hover:underline"
            href={`/clients/${ticket.client.id}`}
          >
            {ticket.client.internalName}
          </Link>
        ) : null}
      </div>
      <p className="text-sm text-muted">
        Replies send as {ticket.mailboxAddress}
      </p>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
        <div className="space-y-4 ui-panel p-4">
          <h2 className="text-sm font-semibold">Conversation</h2>
          {ticket.messages.length === 0 ? (
            <p className="text-sm text-muted">No messages yet.</p>
          ) : (
            ticket.messages.map((message) => (
              <article
                className={
                  message.direction === "INTERNAL"
                    ? "rounded-xl bg-white/[0.02] p-4 text-muted"
                    : "rounded-xl bg-white/[0.03] p-4"
                }
                key={message.id}
              >
                <p className="text-xs text-muted">
                  {message.direction} · {message.fromAddress}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                  {message.textBody}
                </p>
              </article>
            ))
          )}
          <TicketConversationWithPresence
            actionable={ticket.actionable}
            firstRespondedAt={ticket.firstRespondedAt}
            initialPresence={presence}
            mergeContext={mergeContext}
            suggestedReply={latestInsight?.suggestedReply ?? null}
            templates={templates}
            ticketId={ticket.id}
          />
        </div>
        <div className="space-y-5">
          <TicketGuidancePanel items={guidance} />
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">Status</h2>
            <StatusForm status={ticket.status} ticketId={ticket.id} />
            <div className="mt-3 text-sm">
              <p className="text-muted">Org SLA uses the ticket priority clock.</p>
              <p className={clientDueDanger ? "text-danger" : "text-muted"}>
                Client due:{" "}
                {ticket.clientDueAt
                  ? ticket.clientDueAt.toISOString()
                  : (ticket.clientDueLabel ?? "Not set")}
              </p>
            </div>
          </div>
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">Triage</h2>
            <TriageForm
              actionable={ticket.actionable}
              category={ticket.category}
              clientDueLabel={ticket.clientDueLabel}
              intakeChannel={ticket.intakeChannel}
              projectReference={ticket.projectReference}
              ticketId={ticket.id}
            />
          </div>
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">Assets</h2>
            {ticket.fileLinks.length === 0 ? (
              <p className="text-sm text-muted">No file links on this ticket</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {ticket.fileLinks.map((link) => (
                  <li key={link.id}>
                    <a
                      className="text-accent hover:underline"
                      href={link.url}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {link.provider} · {link.host}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">Related tickets</h2>
            {related.length === 0 ? (
              <p className="text-sm text-muted">No related tickets.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {related.map((item) => (
                  <li key={item.id}>
                    <Link className="text-accent hover:underline" href={`/workspace/tickets/${item.id}`}>
                      {item.number}
                    </Link>
                    <span className="text-muted"> · {item.subject}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">AI suggestion</h2>
            {!latestInsight || latestInsight.status === "FAILED" ? (
              <p className="text-sm text-muted">
                Advisory AI is unavailable. Ticketing continues without it.
              </p>
            ) : latestInsight.status === "PENDING" ? (
              <p className="text-sm text-muted">
                Analyzing the latest email…
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <p>{latestInsight.summary}</p>
                <p className="text-muted">{latestInsight.suggestedReply}</p>
                <ApplyAiTriageForm
                  currentCategory={ticket.category}
                  currentPriority={ticket.priority}
                  insight={{
                    id: latestInsight.id,
                    category: latestInsight.category,
                    priority: latestInsight.priority,
                    summary: latestInsight.summary,
                  }}
                  ticketId={ticket.id}
                />
              </div>
            )}
            <button
              className="ui-btn mt-3 px-2.5 py-1 text-[13px]"
              type="button"
            >
              Regenerate
            </button>
          </div>
          <TicketActivityPanel items={activity} />
          <div className="ui-panel p-4">
            <h2 className="mb-3 text-sm font-semibold">Attachments</h2>
            {ticket.attachments.length === 0 ? (
              <p className="text-sm text-muted">
                No email attachments on this ticket.
              </p>
            ) : (
              <ul className="space-y-3 text-sm">
                {ticket.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <p>
                      {attachment.fileName} · {attachment.scanStatus}
                    </p>
                    {attachment.scanStatus === "CLEAN" ? (
                      <AttachmentDownloadForm attachmentId={attachment.id} />
                    ) : (
                      <p className="mt-1 text-xs text-danger">
                        Download denied until the file is clean.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function isClientDueSoon(dueAt: Date | null): boolean {
  if (!dueAt) {
    return false;
  }
  return dueAt.getTime() <= new Date().getTime() + 2 * 60 * 60 * 1000;
}

function TicketFilters({
  search,
  status,
}: {
  search?: string;
  status?: string;
}) {
  const active = status ?? "";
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
            href={ticketFilterHref(tab.value, search)}
            key={tab.label}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <form className="flex min-w-0 flex-1 flex-wrap gap-2 lg:max-w-md lg:justify-end">
        {active ? <input name="status" type="hidden" value={active} /> : null}
        <input
          aria-label="Search tickets"
          className="ui-field min-w-48 flex-1 px-2.5 py-1.5 text-[13px]"
          defaultValue={search}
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

function ticketFilterHref(status: string, search?: string): string {
  const params = new URLSearchParams();
  if (search) {
    params.set("q", search);
  }
  if (status) {
    params.set("status", status);
  }
  const query = params.toString();
  return query ? `?${query}` : "?";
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
