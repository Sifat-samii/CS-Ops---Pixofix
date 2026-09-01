import { ArrowRightLeft, Inbox, UsersRound } from "lucide-react";
import Link from "next/link";

import type { AppRole } from "../../lib/auth/authorization";
import { PRESENCE_LABELS, PRESENCE_TONE } from "../../lib/presence/domain/indicator";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
import {
  claimAllowed,
  pagePrimaryKind,
  type NextBestActionKind,
} from "../../lib/tickets/domain/next-best-action";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { statusBadgeTone } from "../../lib/tickets/domain/status-tone";
import type { DeskPlay, DeskPlayRow } from "../../lib/tickets/server/dashboard";
import type { TicketListView } from "../../lib/tickets/server/ticket-service";
import {
  ClaimTicketForm,
  DeskPlayUpdated,
  ReleaseTicketForm,
} from "./desk-play-controls";
import { DeskRefresh } from "./desk-refresh";
import { PageHeader } from "./page-header";
import { TicketChromeBadge } from "./ticket-chrome-badge";

const PAGE_CTA_KINDS = new Set<NextBestActionKind>([
  "PRESENT",
  "ACCEPT_HANDOVER",
  "BLOCKED_SIGNOFF",
]);

export function DeskPlayView({
  play,
  role,
  view,
}: {
  play: DeskPlay;
  role: AppRole;
  view: TicketListView;
}) {
  const isAdmin = role === "ADMIN";
  const canClaim = isAdmin || claimAllowed(play.ops.clockAction);
  const primary = pagePrimaryKind({
    clockAction: play.ops.clockAction,
    incomingHandovers: play.ops.incomingHandovers,
    blocksSignOff: play.ops.blocksSignOff,
    liveCount: play.liveTotal,
  });
  const recommendedIsPageCta = primary !== null && PAGE_CTA_KINDS.has(primary);
  const recommendedTicket = recommendedIsPageCta ? null : (play.liveItems[0] ?? null);
  const upNext = recommendedTicket ? play.liveItems.slice(1) : play.liveItems;
  const showClaimQueue =
    isAdmin || play.liveTotal === 0 || view === "unassigned";
  const onShift = play.ops.clockAction === "signOff";
  const showClear =
    !isAdmin &&
    onShift &&
    play.liveTotal === 0 &&
    play.claimTotal === 0;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 pb-6">
      <DeskRefresh paused={process.env.PLAYWRIGHT === "1"} />
      <PageHeader
        actions={
          <div className="flex items-center gap-3">
            <DeskPlayUpdated refreshedAt={play.refreshedAt.toISOString()} />
            {isAdmin ? (
              <Link className="ui-btn ui-btn-primary h-9" href="/workspace/assignment">
                <UsersRound aria-hidden size={15} /> Assignment
              </Link>
            ) : null}
          </div>
        }
        kicker="Workspace"
        title="Support Desk"
      />

      {isAdmin && play.floor ? <AdminFloor play={play} /> : null}

      {!isAdmin ? (
        <>
          <BlockerBanners
            blocksSignOff={play.ops.blocksSignOff}
            clockAction={play.ops.clockAction}
            incomingHandovers={play.ops.incomingHandovers}
          />

          {recommendedIsPageCta && primary ? (
            <PageCtaCard kind={primary} />
          ) : recommendedTicket ? (
            <PlayTicketCard
              canClaim={canClaim}
              canOpen
              isAdmin={false}
              own
              recommended
              row={recommendedTicket}
            />
          ) : null}

          {upNext.length > 0 ? (
            <section aria-label="Up next" className="space-y-2">
              <h2 className="ui-kicker">Up next</h2>
              <ul className="space-y-2">
                {upNext.map((row) => (
                  <li key={row.id}>
                    <PlayTicketCard
                      canClaim={canClaim}
                      canOpen
                      compact
                      isAdmin={false}
                      own
                      row={row}
                    />
                  </li>
                ))}
              </ul>
              {play.liveRemainder > 0 ? (
                <p className="text-xs text-muted">
                  {play.liveRemainder} more on{" "}
                  <Link className="underline" href="/workspace/tickets">
                    Ticket Management
                  </Link>
                </p>
              ) : null}
            </section>
          ) : null}

          {play.waitingOnCustomer > 0 ? (
            <p className="text-sm text-muted">
              <Link className="underline" href="/workspace/tickets">
                {play.waitingOnCustomer} waiting on customer
              </Link>
            </p>
          ) : null}

          {showClear ? (
            <p className="rounded-xl border border-border bg-white/[0.02] px-4 py-6 text-sm text-muted">
              You’re clear
              {play.waitingOnCustomer > 0
                ? ` · ${play.waitingOnCustomer} waiting on customer`
                : ""}
            </p>
          ) : null}
        </>
      ) : null}

      {showClaimQueue ? (
        <section aria-label={isAdmin ? "Queue peek" : "Claim queue"} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="ui-kicker">
              {isAdmin ? "Queue peek" : "Claim"}
              {play.claimTotal > 0 ? ` · ${play.claimTotal}` : ""}
            </h2>
            {isAdmin ? (
              <Link className="text-xs underline" href="/workspace/assignment">
                Assign on Assignment
              </Link>
            ) : null}
          </div>
          {play.claimItems.length === 0 ? (
            <p className="text-sm text-muted">No unassigned live tickets.</p>
          ) : (
            <ul className="space-y-2">
              {play.claimItems.map((row) => (
                <li key={row.id}>
                  <PlayTicketCard
                    canClaim={canClaim}
                    canOpen={isAdmin}
                    compact
                    isAdmin={isAdmin}
                    own={false}
                    row={row}
                  />
                </li>
              ))}
            </ul>
          )}
          {play.claimRemainder > 0 ? (
            <p className="text-xs text-muted">
              {play.claimRemainder} more unassigned on Ticket Management
            </p>
          ) : null}
        </section>
      ) : null}

      {isAdmin && play.liveTotal > 0 ? (
        <section aria-label="My Tickets" className="space-y-2">
          <h2 className="ui-kicker">My Tickets</h2>
          <ul className="space-y-2">
            {play.liveItems.map((row) => (
              <li key={row.id}>
                <PlayTicketCard
                  canClaim={canClaim}
                  canOpen
                  compact
                  isAdmin
                  own
                  row={row}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function BlockerBanners({
  blocksSignOff,
  clockAction,
  incomingHandovers,
}: {
  blocksSignOff: boolean;
  clockAction: string;
  incomingHandovers: number;
}) {
  const banners: Array<{ key: string; body: string; href?: string }> = [];
  if (clockAction === "present") {
    banners.push({
      key: "present",
      body: "Press Present on your profile chip to start this shift.",
    });
  }
  if (incomingHandovers > 0) {
    banners.push({
      key: "handover",
      body:
        incomingHandovers === 1
          ? "1 incoming handover is waiting."
          : `${incomingHandovers} incoming handovers are waiting.`,
      href: "/workspace/handover",
    });
  }
  if (blocksSignOff) {
    banners.push({
      key: "signoff",
      body: "Sign-off is blocked until live work or a sent handover is cleared.",
      href: "/workspace/handover",
    });
  }
  if (banners.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Shift blockers" className="space-y-2">
      {banners.map((banner) => (
        <li
          className="rounded-xl border border-warning/30 bg-warning/[0.07] px-4 py-3 text-sm"
          key={banner.key}
        >
          {banner.href ? (
            <Link className="underline" href={banner.href}>
              {banner.body}
            </Link>
          ) : (
            banner.body
          )}
        </li>
      ))}
    </ul>
  );
}

function PageCtaCard({ kind }: { kind: NextBestActionKind }) {
  if (kind === "PRESENT") {
    return (
      <article className="rounded-xl border border-warning/35 bg-warning/[0.08] px-5 py-5">
        <p className="ui-kicker">Recommended</p>
        <h2 className="mt-1 text-lg font-semibold">Clock in to start Play</h2>
        <p className="mt-2 text-sm text-muted">
          Press Present on your profile chip in the header. Claim stays disabled
          until you are on shift. You can still open tickets already on My Tickets.
        </p>
      </article>
    );
  }
  if (kind === "ACCEPT_HANDOVER") {
    return (
      <article className="rounded-xl border border-accent/30 bg-accent/[0.07] px-5 py-5">
        <p className="ui-kicker">Recommended</p>
        <h2 className="mt-1 text-lg font-semibold">Accept incoming handover</h2>
        <p className="mt-2 text-sm text-muted">
          Take the incoming batch before claiming Unassigned. SOP-CS-04.
        </p>
        <Link className="ui-btn ui-btn-primary mt-4 h-9" href="/workspace/handover">
          <ArrowRightLeft aria-hidden size={15} /> Open Handover
        </Link>
      </article>
    );
  }
  return (
    <article className="rounded-xl border border-danger/30 bg-danger/[0.07] px-5 py-5">
      <p className="ui-kicker">Recommended</p>
      <h2 className="mt-1 text-lg font-semibold">Sign-off is blocked</h2>
      <p className="mt-2 text-sm text-muted">
        Finish assigned work or cancel a sent handover, then sign off from the
        header.
      </p>
      <Link className="ui-btn mt-4 h-9" href="/workspace/handover">
        Open Handover
      </Link>
    </article>
  );
}

function PlayTicketCard({
  canClaim,
  canOpen,
  compact = false,
  isAdmin,
  own,
  recommended = false,
  row,
}: {
  canClaim: boolean;
  canOpen: boolean;
  compact?: boolean;
  isAdmin: boolean;
  own: boolean;
  recommended?: boolean;
  row: DeskPlayRow;
}) {
  const party = row.clientInternalName ?? row.customerEmail;
  const title = (
    <span className="font-mono text-sm text-accent">{row.number}</span>
  );
  return (
    <article
      className={`rounded-xl border border-border bg-white/[0.02] ${compact ? "px-4 py-3" : "px-5 py-4"}`}
    >
      {recommended ? <p className="ui-kicker mb-2">Recommended</p> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {canOpen ? (
              <Link
                className="hover:underline"
                href={`/workspace/tickets/${row.id}?nba=${row.nba.kind}`}
              >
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
          <p className="truncate text-sm">{party}</p>
          <p className="truncate text-sm text-muted">{row.subject}</p>
          <p className="text-xs text-muted">
            {categoryLabel(row.category)} · {clockLabel(row.clockRemainingMs)}
          </p>
          <p className="text-sm">
            {row.nba.reason}
            {row.nba.sopCode ? (
              <span className="text-muted"> · {row.nba.sopCode}</span>
            ) : null}
          </p>
          {row.boostWhy ? (
            <p className="text-xs text-accent">{row.boostWhy}</p>
          ) : null}
          {!canOpen ? (
            <p className="text-[11px] text-muted">Claim this ticket to open it</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {canOpen ? (
            <Link
              className="ui-btn ui-btn-primary h-8 px-3 text-xs"
              href={`/workspace/tickets/${row.id}?nba=${row.nba.kind}`}
            >
              Open ticket
            </Link>
          ) : (
            <ClaimTicketForm disabled={!canClaim} ticketId={row.id} />
          )}
          {own ? <ReleaseTicketForm ticketId={row.id} /> : null}
          {canOpen && !own && isAdmin ? (
            <ClaimTicketForm disabled={!canClaim} ticketId={row.id} />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function AdminFloor({ play }: { play: DeskPlay }) {
  const floor = play.floor;
  if (!floor) {
    return null;
  }
  return (
    <section
      aria-label="Desk coverage"
      className="space-y-3 rounded-xl border border-border bg-white/[0.02] px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {floor.presence.map((chip) => (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs"
            key={chip.state}
          >
            <span className={`size-2 rounded-full ${PRESENCE_TONE[chip.state]}`} />
            {chip.label} {chip.count}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
          <Inbox aria-hidden size={12} /> Queue {floor.queueSize}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
          Hot {floor.hotQueueCount}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
          <ArrowRightLeft aria-hidden size={12} /> Today {floor.handoverBatchesToday}
        </span>
      </div>
      {floor.flags.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {floor.flags.map((flag) => (
            <li
              className="rounded-lg border border-warning/30 bg-warning/[0.08] px-2 py-1 text-xs"
              key={flag.kind}
            >
              {flag.label}
            </li>
          ))}
        </ul>
      ) : null}
      {floor.people.length > 0 ? (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1 font-medium">Who</th>
              <th className="py-1 font-medium">Presence</th>
              <th className="py-1 font-medium">Live</th>
            </tr>
          </thead>
          <tbody>
            {floor.people.map((person) => (
              <tr className="border-t border-border/60" key={person.userId}>
                <td className="py-1.5">{person.name}</td>
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`size-2 rounded-full ${PRESENCE_TONE[person.presence]}`}
                    />
                    {PRESENCE_LABELS[person.presence]}
                  </span>
                </td>
                <td className="py-1.5">{person.liveCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted">No executives on the floor map.</p>
      )}
    </section>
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
