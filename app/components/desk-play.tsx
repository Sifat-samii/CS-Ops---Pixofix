import { ArrowRightLeft, Flame, Inbox } from "lucide-react";
import Link from "next/link";

import type { AppRole } from "../../lib/auth/authorization";
import { PRESENCE_TONE } from "../../lib/presence/domain/indicator";
import { OVERLOADED_LIVE_COUNT } from "../../lib/tickets/domain/desk-play";
import {
  claimAllowed,
  pagePrimaryKind,
  type NextBestActionKind,
} from "../../lib/tickets/domain/next-best-action";
import {
  FLOOR_PRESENCE_LABELS,
  type DeskFloorPresence,
  type DeskPlay,
} from "../../lib/tickets/server/dashboard";
import type { TicketListView } from "../../lib/tickets/server/ticket-service";
import { DeskClaimRail, PlayTicketCard } from "./desk-claim-rail";
import { DeskPlayUpdated } from "./desk-play-controls";
import { DeskRefresh } from "./desk-refresh";
import { PageHeader } from "./page-header";

const PAGE_CTA_KINDS = new Set<NextBestActionKind>([
  "PRESENT",
  "ACCEPT_HANDOVER",
  "BLOCKED_SIGNOFF",
]);
const FLOOR_PRESENCE_TONE: Record<DeskFloorPresence, string> = {
  ...PRESENCE_TONE,
  OFFLINE: "bg-border",
};

export function DeskPlayView({
  play,
  role,
}: {
  play: DeskPlay;
  role: AppRole;
  view?: TicketListView;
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
          isAdmin ? undefined : (
            <DeskPlayUpdated refreshedAt={play.refreshedAt.toISOString()} />
          )
        }
        kicker="Workspace"
        title="Support Desk"
      />

      {isAdmin && play.floor ? <AdminFloor play={play} /> : null}

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_32rem] xl:items-start">
        <div className="min-w-0 space-y-4">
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
                  You&apos;re clear
                  {play.waitingOnCustomer > 0
                    ? ` · ${play.waitingOnCustomer} waiting on customer`
                    : ""}
                </p>
              ) : null}
            </>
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
        </div>

        <DeskClaimRail canClaim={canClaim} isAdmin={isAdmin} play={play} />
      </div>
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="ui-kicker">Desk coverage</h2>
        <DeskPlayUpdated refreshedAt={play.refreshedAt.toISOString()} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {floor.presence.map((chip) => (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs"
            key={chip.state}
          >
            <span className={`size-2 rounded-full ${FLOOR_PRESENCE_TONE[chip.state]}`} />
            {chip.label} {chip.count}
          </span>
        ))}
        <span
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs"
          title="Unassigned live tickets"
        >
          <Inbox aria-hidden size={12} /> Queue {floor.queueSize}
        </span>
        <span
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs"
          title="Unassigned overdue or due within 2 hours"
        >
          <Flame aria-hidden size={12} /> Hot {floor.hotQueueCount}
        </span>
        <Link
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-hover-fill"
          href="/workspace/handover"
          title="Handover batches dated today"
        >
          <ArrowRightLeft aria-hidden size={12} /> Handovers {floor.handoverBatchesToday}
        </Link>
        {floor.flags.map((flag) => (
          <span
            className="rounded-lg border border-warning/30 bg-warning/[0.08] px-2 py-1 text-xs"
            key={flag.kind}
          >
            {flag.label}
          </span>
        ))}
      </div>
      {floor.people.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {floor.people.map((person) => {
            const overloaded = person.liveCount >= OVERLOADED_LIVE_COUNT;
            return (
              <li
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                  overloaded
                    ? "border-warning/40 bg-warning/[0.07]"
                    : "border-border"
                }`}
                key={person.userId}
              >
                <span className="min-w-0 truncate font-medium">{person.name}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`size-2 rounded-full ${FLOOR_PRESENCE_TONE[person.presence]}`}
                    />
                    {FLOOR_PRESENCE_LABELS[person.presence]}
                  </span>
                  <span
                    className={overloaded ? "font-semibold text-warning" : undefined}
                  >
                    {person.liveCount} live
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">No active executives to show.</p>
      )}
      {floor.recentReleases.length > 0 ? (
        <section aria-label="Recent releases" className="space-y-1.5 border-t border-border/60 pt-3">
          <h3 className="ui-kicker">Recent releases</h3>
          <ul className="space-y-1">
            {floor.recentReleases.map((release) => (
              <li className="text-sm" key={release.id}>
                <Link
                  className="font-mono text-accent hover:underline"
                  href={`/workspace/tickets/${release.ticketId}`}
                >
                  {release.ticketNumber}
                </Link>
                <span className="text-muted"> · {release.releasedByName} · </span>
                {release.cause === "AUTO_SIGN_OFF" ? (
                  <span className="text-warning">Auto sign-off · </span>
                ) : null}
                <span title={release.reason}>
                  {truncateReleaseReason(release.reason)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function truncateReleaseReason(reason: string): string {
  if (reason.length <= 72) {
    return reason;
  }
  return `${reason.slice(0, 71).trimEnd()}…`;
}
