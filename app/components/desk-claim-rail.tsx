"use client";

import Link from "next/link";

import { PLAY_LIST_CAP } from "../../lib/tickets/domain/desk-play";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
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
  const visible = play.claimItems.slice(0, PLAY_LIST_CAP);
  const remainder = Math.max(0, play.claimTotal - visible.length);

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
      {!canClaim ? (
        <p className="text-xs leading-5 text-muted" id="desk-claim-eligibility">
          Claim is available during your assigned shift or approved overtime. Check your <Link className="font-medium text-accent underline" href="/roster/current">roster</Link> and press Present on your profile chip when your shift starts.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-sm text-muted">No client mail waiting.</p>
      ) : (
        <ul
          aria-label="Queued client mail"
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
          {!canOpen && canClaim ? (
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
