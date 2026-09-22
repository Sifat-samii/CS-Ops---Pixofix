"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { statusLabel } from "../../lib/tickets/domain/status-label";
import { statusBadgeTone } from "../../lib/tickets/domain/status-tone";
import { TICKET_STATUSES, type TicketStatus } from "../../lib/tickets/domain/status";
import { TicketChromeBadge } from "./ticket-chrome-badge";
import {
  parseTicketWorkspaceTabs,
  ticketTabFromRow,
  ticketTabPartyName,
  upsertTicketWorkspaceTab,
  type TicketWorkspaceTab,
} from "../../lib/tickets/domain/ticket-session-tabs";
import {
  getTicketWorkspaceTabsServerSnapshot,
  getTicketWorkspaceTabsSnapshot,
  readTicketWorkspaceTabs,
  registerTicketHeaderTab,
  rememberTicketTab,
  subscribeTicketWorkspaceTabs,
  writeTicketWorkspaceTabs,
} from "../../lib/tickets/domain/ticket-session-tabs-store";

export type { TicketWorkspaceTab };
export { ticketTabFromRow };

export function TicketHeaderTabBridge({
  current,
}: {
  current: TicketWorkspaceTab;
}) {
  const key = tabKey(current);
  useLayoutEffect(() => {
    registerTicketHeaderTab(current);
  }, [current, key]);
  useLayoutEffect(() => {
    return () => {
      registerTicketHeaderTab(null);
    };
  }, []);
  return null;
}

type SearchHit = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  href: string;
  status?: TicketStatus;
  number?: string;
  subject?: string;
  clientName?: string | null;
  requesterName?: string | null;
  unreadInbound?: boolean;
};

export function TicketOpenLink({
  tab,
  className,
  children,
  title,
}: {
  tab: TicketWorkspaceTab;
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <Link
      className={className}
      draggable={false}
      href={`/workspace/tickets/${tab.id}`}
      onPointerDown={() => rememberTicketTab(tab)}
      prefetch
      title={title}
    >
      {children}
    </Link>
  );
}

function tabKey(tab: TicketWorkspaceTab): string {
  return [
    tab.id,
    tab.number,
    tab.subject,
    tab.status,
    tab.clientName ?? "",
    tab.requesterName ?? "",
    tab.unreadInbound ? "1" : "0",
  ].join(":");
}

export function TicketWorkspaceTabs({ current }: { current: TicketWorkspaceTab }) {
  const router = useRouter();
  const incomingKey = tabKey(current);
  const storedRaw = useSyncExternalStore(
    subscribeTicketWorkspaceTabs,
    getTicketWorkspaceTabsSnapshot,
    getTicketWorkspaceTabsServerSnapshot,
  );
  let stored: TicketWorkspaceTab[] = [];
  try {
    stored = parseTicketWorkspaceTabs(JSON.parse(storedRaw) as unknown);
  } catch {
    stored = [];
  }
  const tabs = upsertTicketWorkspaceTab(stored, current);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    writeTicketWorkspaceTabs(
      upsertTicketWorkspaceTab(readTicketWorkspaceTabs(), current),
    );
    // Persist the live ticket after hydration; incomingKey avoids a render loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingKey]);

  useEffect(() => {
    document
      .getElementById(`ticket-tab-${current.id}`)
      ?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
  }, [current.id]);

  const backgroundIds = tabs
    .filter((tab) => tab.id !== current.id)
    .map((tab) => tab.id);
  const backgroundKey = backgroundIds.join(",");

  useEffect(() => {
    if (!backgroundKey) {
      return;
    }
    const ids = backgroundKey.split(",");
    let cancelled = false;
    async function refreshUnread() {
      if (document.hidden) return;
      try {
        const response = await fetch(
          `/api/tickets/unread?ids=${encodeURIComponent(ids.join(","))}`,
          { cache: "no-store" },
        );
        if (!response.ok || cancelled) {
          return;
        }
        const data: unknown = await response.json();
        const unread =
          typeof data === "object" &&
          data !== null &&
          "unread" in data &&
          typeof data.unread === "object" &&
          data.unread !== null
            ? (data.unread as Record<string, unknown>)
            : {};
        const storedTabs = readTicketWorkspaceTabs();
        const next = storedTabs.map((tab) => {
          if (tab.id === current.id) {
            return { ...tab, unreadInbound: false };
          }
          if (!(tab.id in unread)) {
            return tab;
          }
          return { ...tab, unreadInbound: unread[tab.id] === true };
        });
        if (
          next.some(
            (tab, index) => tab.unreadInbound !== storedTabs[index]?.unreadInbound,
          )
        ) {
          writeTicketWorkspaceTabs(next);
        }
      } catch {
        // Keep the last known unread dots if the poll fails.
      }
    }
    void refreshUnread();
    const timer = window.setInterval(() => {
      void refreshUnread();
    }, 10_000);
    document.addEventListener("visibilitychange", refreshUnread);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshUnread);
    };
  }, [backgroundKey, current.id]);

  const closeTab = useCallback(
    (id: string) => {
      const remaining = readTicketWorkspaceTabs().filter((tab) => tab.id !== id);
      writeTicketWorkspaceTabs(remaining);
      if (id !== current.id) {
        return;
      }
      const fallback = remaining.at(-1);
      router.push(fallback ? `/workspace/tickets/${fallback.id}` : "/workspace/tickets");
    },
    [current.id, router],
  );

  return (
    <div className="isolate flex h-full min-h-0 min-w-0 flex-1 items-stretch">
      <div className="flex h-full min-w-0 max-w-full items-stretch">
        <ul className="flex h-full min-w-0 items-stretch" role="tablist">
        {tabs.map((tab) => {
          const selected = tab.id === current.id;
          const status = statusLabel(tab.status);
          const unread = tab.unreadInbound && !selected;
          const party = ticketTabPartyName(tab);
          const label = [
            unread ? "Unread" : null,
            status,
            `#${tab.number}`,
            party,
            tab.subject,
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <li
              className={`ticket-session-tab relative flex h-full min-w-0 ${
                selected ? "ticket-session-tab-selected" : ""
              }`}
              id={`ticket-tab-${tab.id}`}
              key={tab.id}
            >
              <Link
                aria-current={selected ? "page" : undefined}
                aria-label={label}
                aria-selected={selected}
                className={`flex h-full min-w-0 w-full flex-col justify-center gap-1 overflow-hidden py-2.5 pr-8 pl-3.5 ${
                  selected ? "text-text-primary" : "text-muted"
                }`}
                href={`/workspace/tickets/${tab.id}`}
                onPointerDown={() => rememberTicketTab(tab)}
                prefetch
                role="tab"
                title={tab.subject}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {unread ? (
                    <span
                      aria-hidden
                      className="size-1.5 shrink-0 rounded-full bg-accent"
                    />
                  ) : null}
                  <span
                    className={`min-w-0 truncate text-left text-[13px] leading-5 ${
                      selected
                        ? "font-semibold text-text-primary"
                        : "font-medium text-text-primary/75"
                    }`}
                  >
                    {party ?? "No client"}
                  </span>
                  <TicketChromeBadge className={statusBadgeTone(tab.status)}>
                    {status}
                  </TicketChromeBadge>
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 font-mono text-[11px] font-semibold tracking-tight whitespace-nowrap ${
                      selected ? "text-text-primary" : "text-text-primary/80"
                    }`}
                  >
                    #{tab.number}
                  </span>
                  <span
                    className="min-w-0 truncate text-left text-[11px] leading-4 text-muted"
                    title={tab.subject}
                  >
                    {tab.subject}
                  </span>
                </span>
              </Link>
              <button
                aria-label={`Close ${tab.number}`}
                className="absolute top-2.5 right-2 grid size-5 place-items-center rounded text-muted opacity-70 transition-opacity hover:bg-hover-fill hover:text-text-primary hover:opacity-100"
                onClick={() => closeTab(tab.id)}
                type="button"
              >
                <X aria-hidden size={11} />
              </button>
            </li>
          );
        })}
        </ul>
      <button
        aria-label="Add ticket tab"
        className="mx-1.5 inline-flex h-8 shrink-0 items-center gap-1 self-center rounded-md px-2.5 text-[12px] font-medium text-muted transition-colors hover:bg-hover-fill hover:text-text-primary"
        onClick={() => setPickerOpen(true)}
        type="button"
      >
        <Plus aria-hidden size={13} />
        Add
      </button>
      </div>
      {pickerOpen ? (
        <AddTicketPicker
          onClose={() => setPickerOpen(false)}
          onPick={(tab) => {
            rememberTicketTab(tab);
            setPickerOpen(false);
            router.push(`/workspace/tickets/${tab.id}`);
          }}
        />
      ) : null}
    </div>
  );
}

function AddTicketPicker({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (tab: TicketWorkspaceTab) => void;
}) {
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const trimmed = query.trim();
  const canSearch = trimmed.length >= 2;

  useEffect(() => {
    if (!canSearch) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/global-search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error("Search failed");
        }
        const data: unknown = await response.json();
        const hits =
          typeof data === "object" &&
          data !== null &&
          "results" in data &&
          Array.isArray(data.results)
            ? data.results.filter((entry): entry is SearchHit => {
                return (
                  typeof entry === "object" &&
                  entry !== null &&
                  typeof (entry as SearchHit).id === "string" &&
                  (entry as SearchHit).category === "Ticket" &&
                  typeof (entry as SearchHit).title === "string" &&
                  typeof (entry as SearchHit).href === "string"
                );
              })
            : [];
        setResults(hits);
        setSearched(true);
      } catch (caught) {
        if ((caught as { name?: string }).name === "AbortError") {
          return;
        }
        setError("Could not search tickets.");
        setResults([]);
        setSearched(true);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canSearch, trimmed]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="ui-panel w-full max-w-md p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <h2 className="text-base font-semibold" id={titleId}>
          Open another ticket
        </h2>
        <p className="mt-1 text-xs text-muted">
          Search tickets you can already open. This does not create a ticket.
        </p>
        <label className="mt-4 block text-xs text-muted">
          Search
          <input
            autoFocus
            aria-label="Search tickets to open"
            className="ui-field mt-1 w-full px-3 py-2 text-sm"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ticket number or subject"
            value={query}
          />
        </label>
        <div className="mt-3 min-h-24">
          {loading && canSearch ? (
            <p className="text-sm text-muted">Searching…</p>
          ) : error && canSearch ? (
            <p className="text-sm text-danger">{error}</p>
          ) : !canSearch ? (
            <p className="text-sm text-muted">Type at least two characters.</p>
          ) : results.length === 0 && searched ? (
            <p className="text-sm text-muted">No matching tickets.</p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {results.map((hit) => (
                <li key={hit.id}>
                  <button
                    className="w-full rounded-md px-2 py-2 text-left text-sm hover:bg-hover-fill"
                    onClick={() => {
                      const ticketId = hit.href.split("/").at(-1) ?? "";
                      const [numberFromTitle, ...subjectParts] = hit.title.split(" - ");
                      onPick(
                        ticketTabFromRow({
                          id: ticketId,
                          number: hit.number || numberFromTitle || ticketId,
                          subject: hit.subject || subjectParts.join(" - ") || hit.title,
                          status:
                            typeof hit.status === "string" &&
                            (TICKET_STATUSES as readonly string[]).includes(hit.status)
                              ? hit.status
                              : "OPEN",
                          clientName: hit.clientName,
                          customerName: hit.requesterName,
                          unreadInbound: hit.unreadInbound === true,
                        }),
                      );
                    }}
                    type="button"
                  >
                    <span className="block font-medium">{hit.title}</span>
                    <span className="block text-xs text-muted">{hit.subtitle}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button className="ui-btn px-3 py-2 text-sm" onClick={onClose} type="button">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
