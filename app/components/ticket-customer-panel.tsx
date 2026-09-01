"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { isNextBestActionKind } from "../../lib/tickets/domain/next-best-action";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import {
  setTicketRailPanelOpen,
  subscribeTicketRailPanel,
  TICKET_CONTEXT_DRAWER_KEY,
  ticketRailPanelOpenServerSnapshot,
  ticketRailPanelOpenSnapshot,
} from "../../lib/tickets/domain/ticket-rail-panel";
import {
  TicketContextRail,
  type TicketContextRailAppId,
} from "./ticket-context-rail";
import {
  HistoryRefreshButton,
  TicketInteractionHistory,
  type InteractionHistoryItem,
} from "./ticket-interaction-history";
import { TicketRailPanel } from "./ticket-rail-panel";

export function TicketCustomerPanel({
  activity,
  ai,
  attachments,
  currentTicketId,
  nba,
  ticket,
  client,
  history,
  knowledge,
}: {
  activity: ReactNode;
  ai: ReactNode;
  attachments: ReactNode;
  currentTicketId: string;
  nba?: string;
  ticket: {
    customerEmail: string;
    customerName: string | null;
  };
  client: {
    id: string;
    internalName: string;
    companyName: string | null;
    timeZone: string | null;
    notes: string | null;
    contacts: Array<{ id: string; name: string | null; email: string | null; kind: string }>;
  } | null;
  history: Array<
    {
      id: string;
      number: string;
      subject: string;
      status: TicketStatus;
      createdAt: Date | string;
    } & Partial<Pick<InteractionHistoryItem, "preview">>
  >;
  knowledge: ReactNode;
}) {
  const displayName = ticket.customerName ?? ticket.customerEmail;
  const historyItems: InteractionHistoryItem[] = history.map((item) => ({
    ...item,
    preview: item.preview ?? "",
  }));
  const getDrawerSnapshot = useCallback(
    () => ticketRailPanelOpenSnapshot(TICKET_CONTEXT_DRAWER_KEY),
    [],
  );
  const drawerOpen = useSyncExternalStore(
    subscribeTicketRailPanel,
    getDrawerSnapshot,
    ticketRailPanelOpenServerSnapshot,
  );
  const [activeApp, setActiveApp] = useState<TicketContextRailAppId>(() =>
    nba && isNextBestActionKind(nba) ? "ai" : "client",
  );

  useEffect(() => {
    if (!nba || !isNextBestActionKind(nba)) {
      return;
    }
    setTicketRailPanelOpen(TICKET_CONTEXT_DRAWER_KEY, true);
  }, [nba]);

  function selectApp(id: TicketContextRailAppId) {
    if (drawerOpen && activeApp === id) {
      setTicketRailPanelOpen(TICKET_CONTEXT_DRAWER_KEY, false);
      return;
    }
    setActiveApp(id);
    setTicketRailPanelOpen(TICKET_CONTEXT_DRAWER_KEY, true);
  }

  return (
    <div
      className={
        drawerOpen
          ? "flex h-full min-h-0 w-full xl:w-[22.5rem]"
          : "flex h-full min-h-0 w-full xl:w-10"
      }
    >
      {drawerOpen ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeApp === "client" ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
              <TicketRailPanel
                actions={
                  client ? (
                    <Link
                      aria-label="Open client account"
                      className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-hover-fill"
                      href={`/clients/${client.id}`}
                    >
                      <ExternalLink aria-hidden size={14} />
                    </Link>
                  ) : null
                }
                header={
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/10 text-xs font-semibold text-accent">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <h2 className="min-w-0 truncate text-sm font-semibold">
                      {ticket.customerName ?? "Name not available"}
                    </h2>
                  </div>
                }
                storageKey="ticket-rail-client"
                title="client details"
              >
                <ClientDetailsBody client={client} ticket={ticket} />
              </TicketRailPanel>
              <TicketRailPanel
                actions={<HistoryRefreshButton />}
                fill
                storageKey="ticket-rail-history"
                title="Interaction history"
              >
                <TicketInteractionHistory
                  clientName={client?.internalName}
                  currentTicketId={currentTicketId}
                  customerEmail={ticket.customerEmail}
                  customerName={ticket.customerName}
                  history={historyItems}
                />
              </TicketRailPanel>
            </div>
          ) : null}
          {activeApp === "ai" ? (
            <ContextAppFrame title="AI assist">{ai}</ContextAppFrame>
          ) : null}
          {activeApp === "knowledge" ? (
            <ContextAppFrame title="Knowledge base">{knowledge}</ContextAppFrame>
          ) : null}
          {activeApp === "attachments" ? (
            <ContextAppFrame title="Attachments">{attachments}</ContextAppFrame>
          ) : null}
          {activeApp === "activity" ? (
            <ContextAppFrame title="Activity">{activity}</ContextAppFrame>
          ) : null}
        </div>
      ) : null}
      <TicketContextRail
        activeApp={activeApp}
        drawerOpen={drawerOpen}
        onSelect={selectApp}
      />
    </div>
  );
}

function ContextAppFrame({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center border-b border-border px-3 py-2">
        <h2 className="min-w-0 flex-1 text-sm font-semibold">{title}</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </div>
  );
}

function ClientDetailsBody({
  client,
  ticket,
}: {
  client: {
    id: string;
    internalName: string;
    companyName: string | null;
    timeZone: string | null;
    notes: string | null;
  } | null;
  ticket: { customerEmail: string; customerName: string | null };
}) {
  return (
    <div className="space-y-3 px-3 py-3">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
        <dt className="text-xs text-muted">Email</dt>
        <dd className="min-w-0">
          <a
            className="break-all text-accent hover:underline"
            href={`mailto:${ticket.customerEmail}`}
          >
            {ticket.customerEmail}
          </a>
        </dd>
        {client?.timeZone ? (
          <>
            <dt className="text-xs text-muted">Local time</dt>
            <dd className="text-text-primary">
              <CustomerLocalTime timeZone={client.timeZone} />
            </dd>
          </>
        ) : null}
        {client ? (
          <>
            <dt className="text-xs text-muted">Account</dt>
            <dd className="min-w-0">
              <Link
                className="font-semibold text-accent hover:underline"
                href={`/clients/${client.id}`}
              >
                {client.internalName}
              </Link>
              {client.companyName ? (
                <p className="text-xs text-muted">{client.companyName}</p>
              ) : null}
            </dd>
          </>
        ) : null}
      </dl>
      {client ? (
        <div>
          <p className="mb-1 text-xs text-muted">Notes</p>
          {client.notes ? (
            <p className="max-h-40 min-h-[4.5rem] overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-background/40 px-2 py-1.5 text-xs text-text-primary/80">
              {client.notes}
            </p>
          ) : (
            <p className="min-h-[4.5rem] rounded-md border border-border bg-background/40 px-2 py-1.5 text-xs text-muted">
              No notes
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted">No linked client account</p>
      )}
    </div>
  );
}

function CustomerLocalTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return <>{formatCustomerLocalTime(now, timeZone)}</>;
}

function formatCustomerLocalTime(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
    timeZoneName: "short",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const weekday = value("weekday");
  const hour = value("hour");
  const minute = value("minute");
  const zone = value("timeZoneName");
  return zone
    ? `${weekday}, ${hour}:${minute} ${zone}`
    : `${weekday}, ${hour}:${minute}`;
}
