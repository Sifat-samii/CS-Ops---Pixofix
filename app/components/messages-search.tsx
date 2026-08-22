"use client";

import { useEffect, useState } from "react";

import {
  searchMessagesAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";
import { FIELD_CLASS } from "./messages-timeline";

export type MessagesSearchHit = {
  conversationId: string;
  messageId: string;
  parentId: string | null;
  snippet: string;
  conversationTitle: string;
};

export function MessagesSearch({
  onSelectHit,
}: {
  onSelectHit: (hit: MessagesSearchHit) => void;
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
        const result: MessageActionState = await searchMessagesAction(
          {},
          formData,
        );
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
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed]);

  return (
    <div className="relative w-full max-w-sm">
      <label className="sr-only" htmlFor="messages-search">
        Search messages
      </label>
      <input
        autoComplete="off"
        className={FIELD_CLASS}
        id="messages-search"
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => {
          if (trimmed.length > 0) {
            setOpen(true);
          }
        }}
        placeholder="Search messages"
        type="search"
        value={query}
      />
      {trimmed.length > 0 && open ? (
        <div className="absolute top-full right-0 z-30 mt-2 w-full min-w-[18rem] rounded-xl border border-border bg-elevated p-2 shadow-[0_16px_40px_rgb(0_0_0_/_0.4)]">
          {pending ? (
            <p className="px-2 py-3 text-sm text-muted">Searching…</p>
          ) : error ? (
            <FormError message={error} />
          ) : hits.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted">No messages match</p>
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {hits.map((hit) => (
                <li key={`${hit.conversationId}-${hit.messageId}`}>
                  <button
                    className="w-full rounded-lg px-2 py-2 text-left hover:bg-white/5"
                    onClick={() => {
                      onSelectHit(hit);
                      setOpen(false);
                    }}
                    type="button"
                  >
                    <p className="text-xs font-medium">{hit.conversationTitle}</p>
                    <p className="mt-0.5 truncate text-sm text-muted">{hit.snippet}</p>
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
