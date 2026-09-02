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
  return (
    <TicketWorkspaceFooterContext.Provider value={footerEl}>
      <div className="flex flex-col gap-5">
        <TicketHeaderTabBridge current={currentTab} />
        <div className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
          <div className="grid min-h-0 flex-1 overflow-y-auto xl:overflow-hidden xl:grid-cols-[18rem_minmax(0,1fr)_auto]">
            <aside
              className="min-h-0 overflow-y-auto border-b border-border xl:border-b-0 xl:border-r xl:shadow-[1px_0_12px_rgb(15_23_42_/_0.04)] max-xl:max-h-48"
              key="ticket-workspace-properties"
            >
              {left}
            </aside>
            <section
              className="grid h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden border-b border-border xl:border-b-0 max-xl:min-h-[28rem]"
              key="ticket-workspace-conversation"
            >
              <div className="min-h-0 overflow-hidden">{center}</div>
              <div
                className="border-t border-border bg-background/35 shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)] empty:hidden"
                id="ticket-workspace-footer"
                key="ticket-workspace-footer"
                ref={setFooterEl}
              />
            </section>
            <aside
              className="flex min-h-0 max-xl:min-h-[22rem] xl:border-l xl:shadow-[-1px_0_12px_rgb(15_23_42_/_0.04)]"
              id="ticket-customer-context"
              key="ticket-workspace-context"
            >
              {right}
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
