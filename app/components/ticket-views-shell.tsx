"use client";

import { Settings2 } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  setTicketRailPanelOpen,
  subscribeTicketRailPanel,
  TICKET_VIEWS_MANAGE_DRAWER_KEY,
  ticketRailPanelOpenServerSnapshotDefaultClosed,
  ticketRailPanelOpenSnapshotDefaultClosed,
} from "../../lib/tickets/domain/ticket-rail-panel";

const TicketViewsManageContext = createContext<{
  enabled: boolean;
  open: boolean;
  toggle: () => void;
}>({ enabled: false, open: false, toggle() {} });

export function useTicketViewsManage() {
  return useContext(TicketViewsManageContext);
}

export function TicketViewsShell({
  footer,
  manage,
  rail,
  table,
  title,
  toolbar,
  total,
}: {
  footer: ReactNode;
  manage?: ReactNode;
  rail: ReactNode;
  table: ReactNode;
  title: string;
  toolbar: ReactNode;
  total: number;
}) {
  const hasManage = Boolean(manage);
  const getSnapshot = useCallback(
    () => ticketRailPanelOpenSnapshotDefaultClosed(TICKET_VIEWS_MANAGE_DRAWER_KEY),
    [],
  );
  const open = useSyncExternalStore(
    subscribeTicketRailPanel,
    getSnapshot,
    ticketRailPanelOpenServerSnapshotDefaultClosed,
  );

  function toggle() {
    if (!hasManage) {
      return;
    }
    setTicketRailPanelOpen(TICKET_VIEWS_MANAGE_DRAWER_KEY, !open);
  }

  return (
    <TicketViewsManageContext.Provider
      value={{ enabled: hasManage, open: hasManage && open, toggle }}
    >
      <div className="flex h-[calc(100dvh-var(--header))] min-h-0 flex-col overflow-hidden border-b border-border bg-surface shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]">
        <div
          className={`grid min-h-0 flex-1 overflow-y-auto xl:overflow-hidden ${
            hasManage
              ? "xl:grid-cols-[18rem_minmax(0,1fr)_auto]"
              : "xl:grid-cols-[18rem_minmax(0,1fr)]"
          }`}
        >
          <aside className="min-h-0 overflow-y-auto border-b border-border xl:border-b-0 xl:border-r xl:shadow-[1px_0_12px_rgb(15_23_42_/_0.04)] max-xl:max-h-48">
            {rail}
          </aside>
          <section className="grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden border-b border-border xl:border-b-0 max-xl:min-h-[28rem]">
            <div className="border-b border-border bg-surface px-4 py-2 shadow-[0_1px_8px_rgb(15_23_42_/_0.04)]">
              <div className="flex items-center justify-between gap-3">
                <h2 className="truncate text-[15px] font-semibold tracking-[-0.03em]">
                  {title}
                </h2>
                <span className="shrink-0 text-xs text-muted">{total} total</span>
              </div>
              <div className="mt-2">{toolbar}</div>
            </div>
            <div className="min-h-0 overflow-hidden">{table}</div>
            <div className="border-t border-border bg-background/35 px-4 py-2 text-xs text-muted shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)]">
              {footer}
            </div>
          </section>
          {hasManage ? (
            <aside
              className={`flex min-h-0 xl:border-l xl:shadow-[-1px_0_12px_rgb(15_23_42_/_0.04)] ${
                open
                  ? "w-full max-xl:min-h-[22rem] xl:w-[28rem]"
                  : "w-full xl:w-10"
              }`}
            >
              {open ? (
                <div
                  className="flex min-h-0 min-w-0 flex-1 flex-col"
                  id="ticket-views-manager"
                >
                  <div className="flex shrink-0 items-center border-b border-border px-3 py-2">
                    <h2 className="min-w-0 flex-1 text-sm font-semibold">
                      Manage custom views
                    </h2>
                  </div>
                  <div className="min-h-0 flex-1 overflow-hidden">
                    {manage}
                  </div>
                </div>
              ) : null}
              <nav
                aria-label="View manager"
                className="flex w-10 shrink-0 flex-col items-center gap-1 border-l border-border bg-surface py-2 shadow-[-4px_0_12px_rgb(15_23_42_/_0.04)]"
              >
                <button
                  aria-current={open ? "true" : undefined}
                  aria-label="Manage custom views"
                  aria-pressed={open}
                  className={`grid size-8 place-items-center rounded-md ${
                    open
                      ? "bg-accent/15 text-accent shadow-sm"
                      : "text-muted hover:bg-hover-fill hover:text-text-primary"
                  }`}
                  onClick={toggle}
                  type="button"
                >
                  <Settings2 aria-hidden size={16} />
                </button>
              </nav>
            </aside>
          ) : null}
        </div>
      </div>
    </TicketViewsManageContext.Provider>
  );
}
