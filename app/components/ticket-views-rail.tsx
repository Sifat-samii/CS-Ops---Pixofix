"use client";

import { Settings2 } from "lucide-react";
import Link from "next/link";

import type { AppRole } from "../../lib/auth/authorization";
import type { TicketViewWithCount } from "../../lib/tickets/server/view-service";
import type { TicketViewsUrlState } from "../(protected)/workspace/tickets/(views)/query";
import { buildTicketViewsHref } from "../(protected)/workspace/tickets/(views)/query";
import { useTicketViewsManage } from "./ticket-views-shell";

export function TicketViewsRail({
  role,
  state,
  views,
}: {
  role: AppRole;
  state: TicketViewsUrlState;
  views: TicketViewWithCount[];
}) {
  const manage = useTicketViewsManage();
  const ticketViews = views.filter((view) => view.railGroup !== "NOISE");
  const noiseViews = views.filter((view) => view.railGroup === "NOISE");

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-3 py-3">
        <h2 className="text-sm font-semibold">Ticket Views</h2>
        {role === "ADMIN" && manage.enabled ? (
          <button
            aria-pressed={manage.open}
            className="ui-btn h-8 gap-1.5 px-2.5 text-xs"
            onClick={manage.toggle}
            type="button"
          >
            <Settings2 aria-hidden size={13} />
            Manage
          </button>
        ) : null}
      </div>

      {ticketViews.length === 0 ? (
        <div className="mx-3 mb-3 rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted">
          No ticket views available.
        </div>
      ) : (
        <ViewLinks label="Ticket views" state={state} views={ticketViews} />
      )}

      {noiseViews.length > 0 ? (
        <div className="border-t border-border">
          <h3 className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">
            Noise
          </h3>
          <ViewLinks label="Noise emails" state={state} views={noiseViews} />
        </div>
      ) : null}
    </div>
  );
}

function ViewLinks({
  label,
  state,
  views,
}: {
  label: string;
  state: TicketViewsUrlState;
  views: TicketViewWithCount[];
}) {
  return (
    <nav aria-label={label} className="border-t border-border">
      {views.map((view) => {
        const active = state.v === view.slug;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 border-b border-border px-3 py-2.5 text-sm transition ${
              active
                ? "bg-accent/10 font-medium text-text-primary shadow-[inset_3px_0_0_var(--accent)]"
                : "text-text-primary hover:bg-accent/[0.04]"
            }`}
            href={buildTicketViewsHref(state, { v: view.slug })}
            key={view.id}
            title={view.description || undefined}
          >
            <p className="truncate">{view.name}</p>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-muted">
              {view.baseCount}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
