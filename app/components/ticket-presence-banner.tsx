"use client";

import { useCallback, useEffect, useState } from "react";

import type { PresenceState } from "../../lib/tickets/domain/presence";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import type { TemplateMergeContext } from "../../lib/tickets/domain/template-merge";
import { TicketConversationSection } from "./ticket-conversation-composer";

const POLL_MS = 5_000;

async function postTicketPresence(ticketId: string, state: PresenceState) {
  await fetch("/api/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticketId, state }),
  });
}

function useTicketPresence(
  ticketId: string,
  initial: { lines: string[]; replyBlocked: boolean },
) {
  const [lines, setLines] = useState(initial.lines);
  const [replyBlocked, setReplyBlocked] = useState(initial.replyBlocked);

  const sync = useCallback(async () => {
    if (document.hidden) {
      return;
    }
    try {
      const response = await fetch(
        `/api/presence?ticketId=${encodeURIComponent(ticketId)}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        return;
      }
      const data: unknown = await response.json();
      if (
        typeof data === "object" &&
        data !== null &&
        "lines" in data &&
        Array.isArray(data.lines)
      ) {
        setLines(
          data.lines.filter((line): line is string => typeof line === "string"),
        );
      }
      if (
        typeof data === "object" &&
        data !== null &&
        "replyBlocked" in data &&
        typeof data.replyBlocked === "boolean"
      ) {
        setReplyBlocked(data.replyBlocked);
      }
    } catch {
      // Keep the last known banner state if polling fails.
    }
  }, [ticketId]);

  useEffect(() => {
    void postTicketPresence(ticketId, "VIEWING");
    const timer = window.setInterval(() => {
      void sync();
    }, POLL_MS);
    const onVisibility = () => {
      void sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [sync, ticketId]);

  const notifyDraftActivity = useCallback(
    (draft: string) => {
      void postTicketPresence(ticketId, draft.trim() ? "REPLYING" : "VIEWING");
    },
    [ticketId],
  );

  return { lines, replyBlocked, notifyDraftActivity };
}

export function TicketPresenceBanner({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <div aria-live="polite" className="space-y-2" role="status">
      {lines.map((line) => (
        <p
          className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning"
          key={line}
        >
          {line}
        </p>
      ))}
    </div>
  );
}

export function TicketConversationWithPresence({
  actorDesignation,
  actorName,
  canWork = true,
  customerEmail,
  initialCc,
  initialPresence,
  mailboxAddress,
  mergeContext,
  suggestedReply,
  templates,
  ticketId,
  ticketStatus,
}: {
  actorDesignation: string;
  actorName: string;
  canWork?: boolean;
  customerEmail: string;
  initialCc: string[];
  initialPresence: { lines: string[]; replyBlocked: boolean };
  mailboxAddress: string;
  mergeContext?: TemplateMergeContext;
  suggestedReply: string | null;
  templates: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
  ticketStatus: TicketStatus;
}) {
  const { lines, replyBlocked, notifyDraftActivity } = useTicketPresence(
    ticketId,
    initialPresence,
  );

  return (
    <>
      <TicketPresenceBanner lines={lines} />
      <TicketConversationSection
        actorDesignation={actorDesignation}
        actorName={actorName}
        canWork={canWork}
        customerEmail={customerEmail}
        initialCc={initialCc}
        mailboxAddress={mailboxAddress}
        mergeContext={mergeContext}
        onDraftActivity={notifyDraftActivity}
        replyBlocked={replyBlocked}
        suggestedReply={suggestedReply}
        templates={templates}
        ticketId={ticketId}
        ticketStatus={ticketStatus}
      />
    </>
  );
}
