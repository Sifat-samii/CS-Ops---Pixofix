"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";

import {
  setTicketRailPanelOpen,
  subscribeTicketRailPanel,
  ticketRailPanelOpenServerSnapshot,
  ticketRailPanelOpenSnapshot,
} from "../../lib/tickets/domain/ticket-rail-panel";

export function TicketRailPanel({
  storageKey,
  title,
  header,
  actions,
  fill = false,
  children,
}: {
  storageKey: string;
  title: string;
  header?: ReactNode;
  actions?: ReactNode;
  fill?: boolean;
  children: ReactNode;
}) {
  const getSnapshot = useCallback(
    () => ticketRailPanelOpenSnapshot(storageKey),
    [storageKey],
  );
  const open = useSyncExternalStore(
    subscribeTicketRailPanel,
    getSnapshot,
    ticketRailPanelOpenServerSnapshot,
  );

  function toggle() {
    setTicketRailPanelOpen(storageKey, !open);
  }

  return (
    <section
      className={
        fill && open
          ? "flex min-h-0 flex-1 flex-col border-b border-border last:border-b-0"
          : "shrink-0 border-b border-border last:border-b-0"
      }
    >
      <div className="flex items-center gap-1 px-3 py-2">
        <div className="min-w-0 flex-1">{header ?? <h2 className="text-sm font-semibold">{title}</h2>}</div>
        {actions}
        <button
          aria-expanded={open}
          aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
          className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-hover-fill"
          onClick={toggle}
          type="button"
        >
          {open ? <ChevronUp aria-hidden size={16} /> : <ChevronDown aria-hidden size={16} />}
        </button>
      </div>
      {open ? (
        <div className={fill ? "min-h-0 flex-1 overflow-y-auto" : undefined}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
