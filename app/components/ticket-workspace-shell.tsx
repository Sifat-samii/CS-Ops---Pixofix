"use client";

import type { ReactNode } from "react";
import { useState } from "react";

import {
  TicketHeaderTabBridge,
  type TicketWorkspaceTab,
} from "./ticket-workspace-tabs";
import { TicketWorkspaceFooterContext } from "./ticket-workspace-footer";

export function TicketWorkspaceShell({
  currentTab,
  left,
  center,
  right,
  more,
}: {
  currentTab: TicketWorkspaceTab;
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
  more: ReactNode;
}) {
  const [footerEl, setFooterEl] = useState<HTMLDivElement | null>(null);
  const [pane, setPane] = useState<"conversation" | "properties" | "context">("conversation");
  return (
    <TicketWorkspaceFooterContext.Provider value={footerEl}>
      <div className="flex flex-col gap-5">
        <TicketHeaderTabBridge current={currentTab} />
        <div className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
          <nav aria-label="Ticket panes" className="flex shrink-0 border-b border-border xl:hidden">
            {([['conversation', 'Conversation'], ['properties', 'Properties'], ['context', 'Client context']] as const).map(([id, label]) => (
              <button aria-controls={`ticket-pane-${id}`} aria-pressed={pane === id} className={`min-h-11 min-w-0 flex-1 border-b-2 px-2 text-xs font-medium ${pane === id ? 'border-accent text-accent' : 'border-transparent text-muted hover:bg-hover-fill'}`} key={id} onClick={() => setPane(id)} type="button">{label}</button>
            ))}
          </nav>
          <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden xl:grid-cols-[18rem_minmax(0,1fr)_auto]">
            <aside
              className={`min-h-0 min-w-0 overflow-y-auto overscroll-contain xl:block xl:border-r xl:border-border ${pane === "properties" ? "block" : "hidden"}`}
              id="ticket-pane-properties"
              key="ticket-workspace-properties"
            >
              {left}
            </aside>
            <section
              className={`${pane === "conversation" ? "grid" : "hidden"} h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden xl:grid`}
              id="ticket-pane-conversation"
              key="ticket-workspace-conversation"
            >
              <div className="ticket-conversation-scroll min-h-0 overflow-hidden">{center}</div>
              <div
                className="border-t border-border bg-background/35 shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)] empty:hidden"
                id="ticket-workspace-footer"
                key="ticket-workspace-footer"
                ref={setFooterEl}
              />
            </section>
            <aside
              className={`${pane === "context" ? "flex" : "hidden"} min-h-0 min-w-0 overflow-y-auto overscroll-contain xl:flex xl:border-l xl:border-border`}
              id="ticket-customer-context"
              key="ticket-workspace-context"
            >
              <div className="flex min-h-0 min-w-0 flex-1" id="ticket-pane-context">{right}</div>
            </aside>
          </div>
        </div>
        <div className="p-4 sm:p-5" key="ticket-workspace-more">
          {more}
        </div>
      </div>
    </TicketWorkspaceFooterContext.Provider>
  );
}
