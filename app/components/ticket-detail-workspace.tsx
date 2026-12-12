import {
  BriefcaseBusiness,
  Clock3,
  Mail,
  MessageSquareText,
} from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

import { createFollowUpTicketAction } from "../(protected)/tickets/actions";
import { intakeChannelLabel } from "../../lib/tickets/domain/category-labels";
import { priorityLabel } from "../../lib/tickets/domain/priority";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import {
  priorityBadgeTone,
  statusBadgeTone,
} from "../../lib/tickets/domain/status-tone";
import { ticketTabFromRow } from "../../lib/tickets/domain/ticket-session-tabs";
import type { TicketDetailWorkspace } from "../../lib/tickets/server/ticket-detail";
import { TicketAiAssistPanel } from "./ticket-ai-assist-panel";
import { TicketActivityPanel } from "./ticket-activity-panel";
import { TicketAttachmentsPanel } from "./ticket-attachments-panel";
import { TicketCustomerPanel } from "./ticket-customer-panel";
import { TriageForm } from "./ticket-triage-forms";
import { PendingButton } from "./pending-button";
import { TicketGuidancePanel } from "./ticket-guidance-panel";
import { TicketMetadataPanel } from "./ticket-metadata-panel";
import { TicketConversationWithPresence } from "./ticket-presence-banner";
import { TicketChromeBadge } from "./ticket-chrome-badge";
import { TicketNewReplyBanner } from "./ticket-new-reply-banner";
import { TicketThread } from "./ticket-thread";
import { TicketWorkspaceShell } from "./ticket-workspace-shell";

export function TicketDetailView({
  workspace,
}: {
  workspace: TicketDetailWorkspace;
}) {
  const {
    activity,
    actorDesignation,
    actorId,
    actorName,
    agents,
    canAssign,
    canWork,
    client,
    followerCandidates,
    followers,
    guidance,
    history,
    initialCc,
    mergeContext,
    outboundEmailEnabled,
    presence,
    related,
    templates,
    ticket,
  } = workspace;
  const latestInsight = ticket.aiInsights[0];
  const clientDueDanger = isClientDueSoon(ticket.clientDueAt);
  const isClosed = ticket.status === "CLOSED";

  return (
    <TicketWorkspaceShell
      currentTab={ticketTabFromRow({
        id: ticket.id,
        number: ticket.number,
        subject: ticket.subject,
        status: ticket.status,
        clientName: client?.internalName,
        customerName: ticket.customerName,
        customerEmail: ticket.customerEmail,
        unreadInbound: false,
      })}
      left={
        <Fragment key="ticket-workspace-left">
        <TicketMetadataPanel
          actorId={actorId}
          agents={agents}
          canAssign={canAssign}
          canWork={canWork}
          followerCandidates={followerCandidates}
          followers={followers}
          ticket={{
            id: ticket.id,
            customerEmail: ticket.customerEmail,
            customerName: ticket.customerName,
            status: ticket.status,
            priority: ticket.priority,
            category: ticket.category,
            intakeChannel: ticket.intakeChannel,
            actionable: ticket.actionable,
            projectReference: ticket.projectReference,
            clientDueLabel: ticket.clientDueLabel,
            tags: ticket.tags,
            assignee: ticket.assignee,
            client: ticket.client ?? null,
          }}
        />
        </Fragment>
      }
      center={
        <Fragment key="ticket-workspace-center">
        <div className="ticket-conversation-content grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(12rem,1fr)_auto] overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2 shadow-[0_1px_8px_rgb(15_23_42_/_0.04)]">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold tracking-[-0.03em]">
                {ticket.subject}
              </h2>
              <p className="mt-0.5 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden text-xs text-muted">
                <span className="shrink-0">
                  Ticket ID{" "}
                  <span className="font-mono font-semibold text-text-primary">
                    {ticket.number}
                  </span>
                </span>
                <span aria-hidden>·</span>
                <span className="min-w-[6rem] truncate" title={ticket.gmailThreadId}>
                  Thread ID{" "}
                  <span className="font-mono text-text-primary">
                    {ticket.gmailThreadId}
                  </span>
                </span>
                <span aria-hidden>·</span>
                <span className="min-w-0 truncate">
                  Via {ticket.mailboxAddress}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {!ticket.actionable ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-muted/60 bg-hover-fill px-2 py-px text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Noise
                </span>
              ) : null}
              <TicketChromeBadge className={statusBadgeTone(ticket.status)}>
                {statusLabel(ticket.status)}
              </TicketChromeBadge>
              <TicketChromeBadge className={priorityBadgeTone(ticket.priority)}>
                {priorityLabel(ticket.priority)}
              </TicketChromeBadge>
            </div>
          </div>
          <div className="relative h-full min-h-0 overflow-hidden">
            <TicketNewReplyBanner key={ticket.id} ticketId={ticket.id} />
            <TicketThread
              mailboxAddress={ticket.mailboxAddress}
              messages={ticket.messages.map((message) => ({
                ...message,
                sentAt: message.sentAt.toISOString(),
              }))}
            />
          </div>
          {isClosed ? (
            <section className="border-t border-warning/30 bg-warning/[0.06] p-4">
              <h2 className="text-sm font-semibold">This ticket is closed</h2>
              <p className="mt-1 text-sm text-muted">
                Closed tickets cannot be reopened. Create a follow-up to keep
                working on this Gmail thread.
              </p>
              {canWork ? (
                <form action={createFollowUpTicketAction} className="mt-3">
                  <input name="ticketId" type="hidden" value={ticket.id} />
                  <PendingButton pendingLabel="Creating…">
                    Create follow-up
                  </PendingButton>
                </form>
              ) : null}
            </section>
          ) : (
            <div className="ticket-composer-scroll min-h-0 min-w-0 max-h-52 overflow-y-auto border-t border-border">
              <TicketConversationWithPresence
                actorDesignation={actorDesignation}
                actorName={actorName}
                canWork={canWork}
                customerEmail={ticket.customerEmail}
                initialCc={initialCc}
                initialPresence={presence}
                mailboxAddress={ticket.mailboxAddress}
                mergeContext={mergeContext}
                outboundEmailEnabled={outboundEmailEnabled}
                suggestedReply={latestInsight?.suggestedReply ?? null}
                templates={templates}
                ticketId={ticket.id}
                ticketStatus={ticket.status}
              />
            </div>
          )}
        </div>
        </Fragment>
      }
      right={
        <Fragment key="ticket-workspace-right">
        <TicketCustomerPanel
          activity={<TicketActivityPanel items={activity} />}
          ai={
            <TicketAiAssistPanel
              canWork={canWork}
              currentCategory={ticket.category}
              currentPriority={ticket.priority}
              insight={latestInsight ?? null}
              ticketId={ticket.id}
            />
          }
          attachments={
            <TicketAttachmentsPanel
              ticketId={ticket.id}
              resources={workspace.resources}
            />
          }
          client={client}
          currentTicketId={ticket.id}
          history={history}
          knowledge={<TicketGuidancePanel items={guidance} />}
          ticket={{
            customerEmail: ticket.customerEmail,
            customerName: ticket.customerName,
          }}
        />
        </Fragment>
      }
      more={
        <Fragment key="ticket-workspace-more">
        <section
          aria-labelledby="more-on-ticket-title"
          className="space-y-4"
        >
          <h2 className="text-sm font-semibold" id="more-on-ticket-title">
            More on this ticket
          </h2>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="ui-panel p-4">
              <h3 className="mb-3 text-sm font-semibold">Ticket details</h3>
              {canWork ? (
                <TriageForm
                  actionable={ticket.actionable}
                  category={ticket.category}
                  clientDueLabel={ticket.clientDueLabel}
                  intakeChannel={ticket.intakeChannel}
                  projectReference={ticket.projectReference}
                  ticketId={ticket.id}
                />
              ) : (
                <p className="text-sm text-muted">
                  {ticket.actionable ? "Work queue" : "Noise"} ·{" "}
                  {ticket.projectReference ?? "No project reference"}
                </p>
              )}
              {ticket.followUpOf ? (
                <p className="mt-3 text-xs text-muted">
                  Follow-up of{" "}
                  <Link
                    className="font-semibold text-accent hover:underline"
                    href={`/workspace/tickets/${ticket.followUpOf.id}`}
                  >
                    {ticket.followUpOf.number}
                  </Link>
                </p>
              ) : null}
              {ticket.followUps.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs">
                  {ticket.followUps.map((item) => (
                    <li key={item.id}>
                      Follow-up{" "}
                      <Link
                        className="font-semibold text-accent hover:underline"
                        href={`/workspace/tickets/${item.id}`}
                      >
                        {item.number}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className={`mt-3 text-xs ${clientDueDanger ? "text-danger" : "text-muted"}`}>
                Client due:{" "}
                {ticket.clientDueAt
                  ? formatTicketDate(ticket.clientDueAt)
                  : (ticket.clientDueLabel ?? "Not set")}
              </p>
              <div className="mt-4 grid gap-2 text-xs text-muted sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <Clock3 aria-hidden size={14} />
                  Opened {formatTicketDate(ticket.createdAt)}
                </p>
                <p className="flex items-center gap-2">
                  <Mail aria-hidden size={14} />
                  {intakeChannelLabel(ticket.intakeChannel)}
                </p>
                <p className="flex items-center gap-2">
                  <BriefcaseBusiness aria-hidden size={14} />
                  {ticket.projectReference ?? "No project reference"}
                </p>
                <p className="flex items-center gap-2">
                  <MessageSquareText aria-hidden size={14} />
                  {ticket.messages.length} message
                  {ticket.messages.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <div className="ui-panel p-4">
              <h3 className="mb-3 text-sm font-semibold">Related tickets</h3>
              {related.length === 0 ? (
                <p className="text-sm text-muted">No related tickets.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {related.map((item) => (
                    <li key={item.id}>
                      <Link
                        className="text-accent hover:underline"
                        href={`/workspace/tickets/${item.id}`}
                      >
                        {item.number}
                      </Link>
                      <span className="text-muted"> · {item.subject}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
        </Fragment>
      }
    />
  );
}

function isClientDueSoon(dueAt: Date | null): boolean {
  if (!dueAt) {
    return false;
  }
  return dueAt.getTime() <= new Date().getTime() + 2 * 60 * 60 * 1000;
}

function formatTicketDate(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}
