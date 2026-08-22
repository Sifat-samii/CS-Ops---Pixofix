"use client";

import { Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";

import {
  searchMessagesAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";

export type MessagesSearchHit = {
  conversationId: string;
  messageId: string;
  parentId: string | null;
  snippet: string;
  conversationTitle: string;
};

export function MessagesSearch({
  onSelectHit,
  variant = "page",
}: {
  onSelectHit: (hit: MessagesSearchHit) => void;
  variant?: "page" | "rail";
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<MessagesSearchHit[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length === 0) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setPending(true);
        const formData = new FormData();
        formData.set("query", trimmed);
        const result: MessageActionState = await searchMessagesAction({}, formData);
        if (cancelled) {
          return;
        }
        setPending(false);
        setOpen(true);
        if (result.error) {
          setError(result.error);
          setHits([]);
          return;
        }
        setError(undefined);
        setHits((result.hits ?? []).map(toSearchHit));
      })();
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed]);

  return (
    <div className={variant === "rail" ? "relative w-full" : "relative w-full max-w-md"}>
      <label className="sr-only" htmlFor="messages-search">
        Search messages
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
        strokeWidth={1.75}
      />
      <input
        autoComplete="off"
        className={
          variant === "rail"
            ? "w-full rounded-md border border-border/70 bg-elevated/70 py-1.5 pr-3 pl-9 text-[13px] text-text-primary placeholder:text-muted/80 outline-none transition-[border-color,box-shadow] focus:border-accent/40 focus:bg-elevated focus:shadow-[0_0_0_3px_rgb(59_130_246_/_0.1)]"
            : "w-full rounded-lg border border-border/80 bg-elevated/60 py-2 pr-3 pl-9 text-sm text-text-primary placeholder:text-muted/80 outline-none transition-[border-color,box-shadow] focus:border-accent/40 focus:shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]"
        }
        id="messages-search"
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 150);
        }}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          if (next.trim().length === 0) {
            setHits([]);
            setError(undefined);
            setPending(false);
            setOpen(false);
          }
        }}
        onFocus={() => {
          if (trimmed.length > 0) {
            setOpen(true);
          }
        }}
        placeholder={variant === "rail" ? "Find a conversation…" : "Search messages…"}
        type="search"
        value={query}
      />
      {pending ? (
        <Loader2
          aria-hidden
          className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-muted"
        />
      ) : null}
      {trimmed.length > 0 && open ? (
        <div
          className={`absolute top-full z-40 mt-2 w-full overflow-hidden rounded-xl border border-border bg-elevated shadow-xl ${
            variant === "rail" ? "left-0 min-w-0" : "right-0 min-w-[20rem]"
          }`}
        >
          {pending ? (
            <p className="px-4 py-3 text-sm text-muted">Searching…</p>
          ) : error ? (
            <div className="p-3">
              <FormError message={error} />
            </div>
          ) : hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">No messages match</p>
          ) : (
            <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
              {hits.map((hit) => (
                <li key={`${hit.conversationId}-${hit.messageId}`}>
                  <button
                    className="w-full px-4 py-2.5 text-left transition-colors hover:bg-hover-fill"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onSelectHit(hit);
                      setOpen(false);
                      setQuery("");
                    }}
                    type="button"
                  >
                    <p className="text-xs font-semibold text-accent">{hit.conversationTitle}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted">{hit.snippet}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function toSearchHit(hit: {
  conversationId: string;
  messageId: string;
  parentId: string | null;
  snippet: string;
  conversationTitle: string;
}): MessagesSearchHit {
  return {
    conversationId: hit.conversationId,
    messageId: hit.messageId,
    parentId: hit.parentId,
    snippet: hit.snippet,
    conversationTitle: hit.conversationTitle,
  };
}
