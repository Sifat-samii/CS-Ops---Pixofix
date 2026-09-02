"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  useTransition,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";

import { ticketTabFromRow } from "../../lib/tickets/domain/ticket-session-tabs";
import { rememberTicketTab } from "../../lib/tickets/domain/ticket-session-tabs-store";
import { interactionHistoryTime } from "../../lib/tickets/domain/interaction-history";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { statusBadgeTone } from "../../lib/tickets/domain/status-tone";

export type InteractionHistoryItem = {
  id: string;
  number: string;
  subject: string;
  status: TicketStatus;
  createdAt: Date | string;
  preview: string;
};

export function TicketInteractionHistory({
  clientName,
  currentTicketId,
  customerEmail,
  customerName,
  history,
}: {
  clientName?: string;
  currentTicketId: string;
  customerEmail: string;
  customerName: string | null;
  history: InteractionHistoryItem[];
}) {
  const [hovered, setHovered] = useState<{
    item: InteractionHistoryItem;
    rect: DOMRect;
  } | null>(null);

  useEffect(() => {
    if (!hovered) {
      return;
    }
    function hide() {
      setHovered(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        hide();
      }
    }
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", onKey);
    };
  }, [hovered]);

  function remember(item: InteractionHistoryItem) {
    rememberTicketTab(
      ticketTabFromRow({
        id: item.id,
        number: item.number,
        subject: item.subject,
        status: item.status,
        clientName,
        customerName,
        customerEmail,
      }),
    );
  }

  function onRowEnter(
    event: MouseEvent<HTMLElement>,
    item: InteractionHistoryItem,
  ) {
    setHovered({ item, rect: event.currentTarget.getBoundingClientRect() });
  }

  const rowClass =
    "relative flex gap-3 px-3 py-2.5 text-sm hover:bg-accent/10";
  const selectedClass = `${rowClass} bg-accent/10 shadow-[inset_3px_0_0_var(--accent)]`;

  return (
    <div>
      {history.length === 0 ? (
        <p className="px-3 py-3 text-sm text-muted">No tickets for this customer.</p>
      ) : (
        <ul className="relative">
          <span
            aria-hidden
            className="absolute top-3 bottom-3 left-[19px] w-px bg-border"
          />
          {history.map((item) => {
            const current = item.id === currentTicketId;
            const className = current ? selectedClass : rowClass;
            const body = <HistoryLine item={item} />;
            return (
              <li key={item.id}>
                {current ? (
                  <p
                    aria-current="page"
                    className={className}
                    onMouseEnter={(event) => onRowEnter(event, item)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    {body}
                  </p>
                ) : (
                  <Link
                    className={className}
                    href={`/workspace/tickets/${item.id}`}
                    prefetch
                    onMouseEnter={(event) => onRowEnter(event, item)}
                    onMouseLeave={() => setHovered(null)}
                    onPointerDown={() => remember(item)}
                  >
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hovered ? <HistoryPreviewCard item={hovered.item} rect={hovered.rect} /> : null}
    </div>
  );
}

export function HistoryRefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      aria-label="Refresh"
      className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-hover-fill disabled:opacity-60"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      type="button"
    >
      <RefreshCw aria-hidden className={pending ? "animate-spin" : undefined} size={14} />
    </button>
  );
}

function HistoryLine({ item }: { item: InteractionHistoryItem }) {
  const createdAt =
    item.createdAt instanceof Date ? item.createdAt : new Date(item.createdAt);
  return (
    <>
      <span
        aria-hidden
        className={`relative z-10 mt-1.5 size-2 shrink-0 rounded-[2px] ${statusBadgeTone(item.status)}`}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-text-primary">{item.subject}</span>
        <span className="mt-0.5 block text-xs text-muted">
          {interactionHistoryTime(createdAt)}
        </span>
        <span className="mt-0.5 block text-xs text-muted">
          <span className="font-semibold text-text-primary">Status</span>{" "}
          {statusLabel(item.status)}
        </span>
      </span>
    </>
  );
}

function HistoryPreviewCard({
  item,
  rect,
}: {
  item: InteractionHistoryItem;
  rect: DOMRect;
}) {
  const width = 288;
  const left = Math.max(8, rect.left - 8 - width);
  return createPortal(
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 w-72 rounded-md border border-border bg-surface p-3 shadow-lg"
      style={{ top: rect.top, left }}
    >
      <div className="flex items-center gap-2">
        <span
          className={`rounded px-1.5 py-px text-[10px] font-semibold leading-4 ${statusBadgeTone(item.status)}`}
        >
          {statusLabel(item.status)}
        </span>
        <span className="text-xs text-muted">Ticket {item.number}</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-text-primary">{item.subject}</p>
      {item.preview ? (
        <p className="mt-1 line-clamp-5 text-xs leading-5 text-muted">{item.preview}</p>
      ) : null}
    </div>,
    document.body,
  );
}
