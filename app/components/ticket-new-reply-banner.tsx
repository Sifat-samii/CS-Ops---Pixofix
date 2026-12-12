"use client";

import { ArrowDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

const POLL_MS = 15_000;

/** Floats over the thread so a customer reply that lands mid-draft is never missed. */
export function TicketNewReplyBanner({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [hasNew, setHasNew] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (document.hidden) {
        return;
      }
      try {
        const response = await fetch(
          `/api/tickets/unread?ids=${encodeURIComponent(ticketId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as {
          unread?: Record<string, boolean>;
        };
        if (!cancelled && data.unread?.[ticketId]) {
          setHasNew(true);
        }
      } catch {
        // Keep the current state; the next poll retries.
      }
    };
    const timer = window.setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [ticketId]);

  if (!hasNew) {
    return null;
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
      <button
        aria-live="polite"
        className="ui-btn ui-btn-primary pointer-events-auto h-8 gap-1.5 rounded-full px-3 text-xs shadow-lg"
        disabled={isPending}
        onClick={() =>
          startTransition(() => {
            router.refresh();
            setHasNew(false);
          })
        }
        type="button"
      >
        <ArrowDown aria-hidden size={13} />
        {isPending ? "Loading…" : "New customer reply — show"}
      </button>
    </div>
  );
}
