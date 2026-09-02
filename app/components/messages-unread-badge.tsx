"use client";

import { useEffect, useState } from "react";

const POLL_MS = 10_000;

export function MessagesUnreadBadge({ count }: { count: number }) {
  const [liveCount, setLiveCount] = useState(count);

  useEffect(() => {
    let cancelled = false;

    async function pull() {
      if (document.hidden) {
        return;
      }
      try {
        const response = await fetch("/api/messages/unread-count", {
          cache: "no-store",
        });
        if (!response.ok || cancelled) {
          return;
        }
        const data: unknown = await response.json();
        if (
          typeof data === "object" &&
          data !== null &&
          "count" in data &&
          typeof data.count === "number" &&
          Number.isFinite(data.count)
        ) {
          setLiveCount(data.count);
        }
      } catch {
        // Keep the last known count if the poll fails.
      }
    }

    void pull();
    const timer = window.setInterval(pull, POLL_MS);
    document.addEventListener("visibilitychange", pull);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pull);
    };
  }, []);

  if (liveCount <= 0) {
    return null;
  }

  return (
    <span
      aria-label={`${liveCount} unread conversations`}
      className="sidebar-unread-badge ml-auto min-w-4 rounded-full bg-accent px-1.5 py-px text-center text-[10px] font-semibold text-white"
    >
      {liveCount}
    </span>
  );
}
