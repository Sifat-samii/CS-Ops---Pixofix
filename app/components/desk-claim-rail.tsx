"use client";

import Link from "next/link";
import { useState } from "react";

import { PLAY_LIST_CAP } from "../../lib/tickets/domain/desk-play";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
import {
  DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB,
  queuedTicketsForMailbox,
  queueMailboxEmptyCopy,
  type AssignmentQueueMailboxTab,
} from "../../lib/tickets/domain/assignment-queue";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { statusBadgeTone } from "../../lib/tickets/domain/status-tone";
import type { DeskPlay, DeskPlayRow } from "../../lib/tickets/server/dashboard";
import { ClaimTicketForm, ReleaseTicketForm } from "./desk-play-controls";
import { TicketChromeBadge } from "./ticket-chrome-badge";

export function DeskClaimRail({
  canClaim,
  isAdmin,
  play,
}: {
  canClaim: boolean;
  isAdmin: boolean;
  play: DeskPlay;
}) {
  const [mailboxTab, setMailboxTab] = useState<AssignmentQueueMailboxTab>(
    DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB,
  );
  const visibleAll = queuedTicketsForMailbox(play.claimItems, mailboxTab);
  const visible = visibleAll.slice(0, PLAY_LIST_CAP);
  const tabTotal =
    mailboxTab === "PORTAL" ? play.claimPortalTotal : play.claimClientTotal;
  const remainder = Math.max(0, tabTotal - visible.length);

  return (
    <section
      aria-label={isAdmin ? "Queue peek" : "Queue"}
      className="flex min-h-0 flex-col gap-2 xl:sticky xl:top-[calc(var(--header)+1rem)] xl:max-h-[calc(100dvh-var(--header)-1.5rem)] xl:border-l xl:border-border xl:pl-4"
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="ui-kicker">
          {isAdmin ? "Queue peek" : "Queue"}
          {play.claimTotal > 0 ? ` · ${play.claimTotal}` : ""}
        </h2>
      </div>
      <nav
        aria-label="Queue mailbox"
        className="grid grid-cols-2 gap-0.5 rounded-lg bg-hover-fill p-0.5"
        role="tablist"
      >
        <QueueMailboxTab
          active={mailboxTab === "CLIENT"}
          count={play.claimClientTotal}
          label="Client"
          name="Client mail"
          onSelect={() => setMailboxTab("CLIENT")}
        />
        <QueueMailboxTab
          active={mailboxTab === "PORTAL"}
          count={play.claimPortalTotal}
          label="Portal"
          name="Portal mail"
          onSelect={() => setMailboxTab("PORTAL")}
        />
      </nav>
      {visible.length === 0 ? (
        <p className="text-sm text-muted">{queueMailboxEmptyCopy(mailboxTab)}</p>
      ) : (
        <ul
          aria-label={
            mailboxTab === "PORTAL" ? "Queued portal mail" : "Queued client mail"
          }
          className="min-h-0 space-y-2 xl:overflow-y-auto"
          id="desk-queue-mail"
        >
          {visible.map((row) => (
            <li key={row.id}>
              <PlayTicketCard
                canClaim={canClaim}
                canOpen={isAdmin}
                compact
                isAdmin={isAdmin}
                own={false}
                row={row}
                variant="rail"
              />
            </li>
          ))}
        </ul>
      )}
      {remainder > 0 ? (
        <p className="shrink-0 text-xs text-muted">
          {isAdmin ? (
            <>{remainder} more unassigned on Ticket Management</>
          ) : (
            <>{remainder} more in the queue</>
          )}
        </p>
      ) : null}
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
      aria-controls="desk-queue-mail"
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

export function PlayTicketCard({
  canClaim,
  canOpen,
  compact = false,
  isAdmin,
  own,
  recommended = false,
  row,
  variant = "play",
}: {
  canClaim: boolean;
  canOpen: boolean;
  compact?: boolean;
  isAdmin: boolean;
  own: boolean;
  recommended?: boolean;
  row: DeskPlayRow;
  variant?: "play" | "rail";
}) {
  const party = row.clientInternalName ?? row.customerEmail;
  const isRail = variant === "rail";
  const overdue = row.clockRemainingMs < 0;
  const title = (
    <span className="font-mono text-sm font-semibold text-accent">{row.number}</span>
  );
  const openHref = `/workspace/tickets/${row.id}`;
  return (
    <article
      className={`rounded-xl border border-border bg-card ${
        isRail ? "px-3 py-2.5" : compact ? "px-4 py-3" : "px-5 py-4"
      }`}
    >
      {recommended ? <p className="ui-kicker mb-2">Recommended</p> : null}
      <div
        className={
          isRail
            ? "flex flex-col gap-2.5"
            : "flex items-start justify-between gap-4"
        }
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {canOpen ? (
              <Link className="hover:underline" href={openHref}>
                {title}
              </Link>
            ) : (
              <span title="Claim this ticket to open it">{title}</span>
            )}
            <TicketChromeBadge className={statusBadgeTone(row.status)}>
              {statusLabel(row.status)}
            </TicketChromeBadge>
            {row.officeStatus ? (
              <span className="text-xs text-muted">
                {row.officeStatus === "open" ? "Open" : "Sleeping"}
              </span>
            ) : null}
          </div>
          <p className="truncate text-sm font-medium">{party}</p>
          <p className="truncate text-sm text-muted" title={row.subject}>
            {row.subject}
          </p>
          <p className={`text-xs ${overdue ? "text-danger" : "text-muted"}`}>
            {categoryLabel(row.category)} · {clockLabel(row.clockRemainingMs)}
          </p>
          <p className="truncate text-sm">
            {row.nba.reason}
            {row.nba.sopCode ? (
              <span className="text-muted"> · {row.nba.sopCode}</span>
            ) : null}
          </p>
          {row.boostWhy ? (
            <p className="truncate text-xs text-accent">{row.boostWhy}</p>
          ) : null}
          {!canOpen ? (
            <p className="text-[11px] text-muted">Claim this ticket to open it</p>
          ) : null}
        </div>
        <div
          className={
            isRail ? "flex gap-1.5" : "flex shrink-0 items-center gap-2"
          }
        >
          {canOpen ? (
            <Link
              className={`ui-btn ui-btn-primary h-8 px-3 text-xs ${isRail ? "min-w-0 flex-1" : ""}`}
              href={openHref}
            >
              Open ticket
            </Link>
          ) : (
            <ClaimTicketForm
              disabled={!canClaim}
              stretch={isRail}
              ticketId={row.id}
            />
          )}
          {own ? <ReleaseTicketForm requireReason={!isAdmin} ticketId={row.id} /> : null}
          {canOpen && !own && isAdmin ? (
            <ClaimTicketForm
              disabled={!canClaim}
              emphasis="quiet"
              stretch={isRail}
              ticketId={row.id}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function clockLabel(ms: number): string {
  const overdue = ms < 0;
  const totalMinutes = Math.max(0, Math.round(Math.abs(ms) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const body = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return overdue ? `Overdue ${body}` : `${body} left`;
}
