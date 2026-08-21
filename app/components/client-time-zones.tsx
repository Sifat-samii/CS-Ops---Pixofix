"use client";

import { Globe2, Moon, Sun, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import {
  buildClientTimeZoneBoard,
  type ClientTimeZoneDayPeriod,
  type ClientTimeZoneGroup,
  type ClientTimeZoneSource,
  type ClientTimeZoneStatus,
} from "../../lib/clients/domain/time-zones";

export function ClientTimeZones({
  clients,
  error,
}: {
  clients: ClientTimeZoneSource[];
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current?.contains(event.target as Node)) {
        return;
      }
      setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  const board = now ? buildClientTimeZoneBoard(clients, now) : null;
  const openCount = board?.groups.filter((group) => group.status === "open").length ?? 0;
  const zoneCount = board?.groups.filter((group) => group.iana).length ?? 0;

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-controls={dialogId}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Client time zones"
        className="ui-btn h-8 shrink-0 px-2.5 text-[13px]"
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          setNow(new Date());
          setOpen(true);
        }}
        type="button"
      >
        <Globe2 aria-hidden size={15} strokeWidth={1.75} />
        <span className="max-sm:sr-only">Time zones</span>
      </button>
      {open ? (
        <div
          aria-labelledby={titleId}
          className="absolute top-full right-0 z-30 mt-2 w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-elevated shadow-[0_16px_40px_rgb(0_0_0_/_0.4)]"
          id={dialogId}
          role="dialog"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-2.5">
            <div>
              <p className="text-[13px] font-semibold tracking-tight" id={titleId}>
                Client time zones
              </p>
              <p className="text-[11px] text-muted">
                Live clocks next to Bangladesh time
              </p>
            </div>
            <button
              aria-label="Close client time zones"
              className="ui-icon-btn h-7 w-7"
              onClick={() => setOpen(false)}
              type="button"
            >
              <X aria-hidden size={14} />
            </button>
          </div>

          <div className="max-h-[min(36rem,calc(100vh-5.5rem))] space-y-3 overflow-y-auto p-3">
            {error ? (
              <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}

            {board ? (
              <div className="rounded-xl border border-cyan/20 bg-cyan/10 px-3 py-2.5">
                <p className="ui-kicker text-cyan">Bangladesh</p>
                <ClockReadout
                  className="mt-1"
                  dayPeriod={board.bangladeshDayPeriod}
                  size="lg"
                  time={board.bangladeshTime}
                />
                <p className="mt-1.5 text-[11px] text-muted">
                  Office clock · Asia/Dhaka
                  {clients.length > 0
                    ? ` · ${openCount} open · ${zoneCount} ${zoneCount === 1 ? "zone" : "zones"}`
                    : null}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-border px-3 py-2.5">
                <p className="ui-kicker">Bangladesh</p>
                <p className="mt-1 text-[28px] leading-none font-semibold tabular-nums text-muted">
                  --:--:-- --
                </p>
              </div>
            )}

            {error ? null : clients.length === 0 ? (
              <p className="px-1 py-4 text-center text-sm text-muted">
                No clients in the directory yet.
              </p>
            ) : board ? (
              <ul className="space-y-2">
                {board.groups.map((group) => (
                  <TimeZoneGroupCard
                    bangladeshDayPeriod={board.bangladeshDayPeriod}
                    group={group}
                    key={group.key}
                    onNavigate={() => setOpen(false)}
                  />
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TimeZoneGroupCard({
  bangladeshDayPeriod,
  group,
  onNavigate,
}: {
  bangladeshDayPeriod: ClientTimeZoneDayPeriod;
  group: ClientTimeZoneGroup;
  onNavigate: () => void;
}) {
  const mapped = group.iana !== null;
  return (
    <li
      className={`overflow-hidden rounded-xl border border-border ${
        group.status === "open"
          ? "bg-success/10"
          : group.status === "unknown"
            ? "bg-warning/10"
            : "bg-white/[0.02]"
      }`}
    >
      <div className="flex gap-0">
        <span
          aria-hidden
          className={`w-1 shrink-0 ${statusBarClass(group.status)}`}
        />
        <div className="min-w-0 flex-1 px-3 py-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill status={group.status} />
                <p className="truncate text-[13px] font-semibold tracking-tight">
                  {group.label}
                </p>
              </div>
              <p className="mt-0.5 text-[11px] text-muted">
                {[group.country, group.abbreviation].filter(Boolean).join(" · ") ||
                  (mapped ? "Mapped clock" : "No IANA zone")}
              </p>
            </div>
            {mapped && group.dayPeriod ? (
              <ClockReadout
                className="shrink-0"
                dayPeriod={group.dayPeriod}
                size="md"
                time={group.localTime ?? ""}
              />
            ) : null}
          </div>
          {mapped ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
              <span>Bangladesh</span>
              <DayPeriodIcon dayPeriod={bangladeshDayPeriod} size={11} />
              <span className="tabular-nums text-text-primary/80">
                {group.bangladeshTime}
              </span>
            </p>
          ) : (
            <p className="mt-1.5 text-[11px] text-muted">
              Add a timezone on the account card to show a live clock.
            </p>
          )}
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {group.clients.map((client) => (
              <li key={client.id}>
                <Link
                  className="inline-flex max-w-full items-center rounded-full border border-border bg-background/60 px-2 py-0.5 text-[11px] font-medium text-text-primary/90 transition hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                  href={`/clients/${client.id}`}
                  onClick={onNavigate}
                >
                  <span className="truncate">{client.internalName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

function ClockReadout({
  className,
  dayPeriod,
  size,
  time,
}: {
  className?: string;
  dayPeriod: ClientTimeZoneDayPeriod;
  size: "lg" | "md";
  time: string;
}) {
  const timeClass =
    size === "lg"
      ? "text-[28px] leading-none font-semibold tracking-tight tabular-nums"
      : "text-right text-[18px] leading-none font-semibold tracking-tight tabular-nums";
  return (
    <p className={`flex items-center gap-2 ${className ?? ""}`.trim()}>
      <DayPeriodIcon dayPeriod={dayPeriod} size={size === "lg" ? 22 : 16} />
      <span className={timeClass}>{time}</span>
    </p>
  );
}

function DayPeriodIcon({
  dayPeriod,
  size,
}: {
  dayPeriod: ClientTimeZoneDayPeriod;
  size: number;
}) {
  const Icon = dayPeriod === "day" ? Sun : Moon;
  const label = dayPeriod === "day" ? "Day" : "Night";
  return (
    <span
      aria-label={label}
      className={
        dayPeriod === "day"
          ? "shrink-0 text-warning"
          : "shrink-0 text-cyan"
      }
      title={label}
    >
      <Icon aria-hidden size={size} strokeWidth={2} />
    </span>
  );
}

function StatusPill({ status }: { status: ClientTimeZoneStatus }) {
  const label = status === "open" ? "Open" : status === "sleeping" ? "Sleeping" : "Unknown";
  return (
    <span
      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${statusPillClass(status)}`}
    >
      {label}
    </span>
  );
}

function statusBarClass(status: ClientTimeZoneStatus): string {
  if (status === "open") {
    return "bg-success";
  }
  if (status === "sleeping") {
    return "bg-muted/45";
  }
  return "bg-warning";
}

function statusPillClass(status: ClientTimeZoneStatus): string {
  if (status === "open") {
    return "bg-success/15 text-success";
  }
  if (status === "sleeping") {
    return "bg-white/[0.06] text-muted";
  }
  return "bg-warning/15 text-warning";
}
