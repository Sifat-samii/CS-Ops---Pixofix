"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  PRESENCE_LABELS,
  type PresenceIndicator,
} from "../../lib/presence/domain/indicator";

const POLL_MS = 5000;

type PresenceContextValue = {
  refresh: () => Promise<void>;
  statuses: Record<string, PresenceIndicator>;
};

const PresenceContext = createContext<PresenceContextValue>({
  refresh: async () => {},
  statuses: {},
});

export function PresenceProvider({
  children,
  initialStatuses,
}: {
  children: ReactNode;
  initialStatuses: Record<string, PresenceIndicator>;
}) {
  const initialKey = JSON.stringify(initialStatuses);
  const [seenKey, setSeenKey] = useState(initialKey);
  const [polled, setPolled] = useState<Record<string, PresenceIndicator> | null>(
    null,
  );
  const refreshInFlight = useRef(false);
  if (initialKey !== seenKey) {
    setSeenKey(initialKey);
    setPolled(null);
  }
  const statuses = polled ?? initialStatuses;

  const load = useCallback(async (fresh: boolean) => {
    if (document.hidden || refreshInFlight.current) {
      return;
    }
    refreshInFlight.current = true;
    try {
      const response = await fetch(
        fresh ? "/api/presence?fresh=1" : "/api/presence",
        { cache: "no-store" },
      );
      if (!response.ok) {
        return;
      }
      const data: unknown = await response.json();
      const next = parseStatuses(data);
      if (next) {
        setPolled(next);
      }
    } catch {
      // Keep the last known map if the poll fails.
    } finally {
      refreshInFlight.current = false;
    }
  }, []);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    const bootstrap = window.setTimeout(() => {
      void load(false);
    }, 0);
    const timer = window.setInterval(() => void load(false), POLL_MS);
    const onVisible = () => {
      if (!document.hidden) {
        void load(false);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(bootstrap);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const value = useMemo(
    () => ({
      refresh,
      statuses,
    }),
    [refresh, statuses],
  );

  return (
    <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
  );
}

export function usePresence(userId: string): PresenceIndicator | null {
  return useContext(PresenceContext).statuses[userId] ?? null;
}

export function usePresenceRefresh(): () => Promise<void> {
  return useContext(PresenceContext).refresh;
}

function parseStatuses(
  data: unknown,
): Record<string, PresenceIndicator> | null {
  if (!data || typeof data !== "object" || !("statuses" in data)) {
    return null;
  }
  const raw = (data as { statuses: unknown }).statuses;
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const statuses: Record<string, PresenceIndicator> = {};
  for (const [userId, value] of Object.entries(raw)) {
    if (typeof value === "string" && value in PRESENCE_LABELS) {
      statuses[userId] = value as PresenceIndicator;
    }
  }
  return statuses;
}
