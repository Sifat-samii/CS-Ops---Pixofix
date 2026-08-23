"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const POLL_MS = 10_000;

export function NotificationsBell({ count }: { count: number }) {
  const [liveCount, setLiveCount] = useState(count);

  useEffect(() => {
    let cancelled = false;

    async function pull() {
      if (document.hidden) {
        return;
      }
      try {
        const response = await fetch("/api/notifications/unread-count", {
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

  const label =
    liveCount > 0
      ? `Notifications, ${liveCount} unread`
      : "Notifications";

  return (
    <Link
      aria-label={label}
      className="ui-icon-btn relative"
      href="/notifications"
    >
      <Bell aria-hidden size={15} />
      {liveCount > 0 ? (
        <span
          aria-hidden
          className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-white"
        >
          {liveCount > 99 ? "99+" : liveCount}
        </span>
      ) : null}
    </Link>
  );
}
