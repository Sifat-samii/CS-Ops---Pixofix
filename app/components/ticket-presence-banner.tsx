"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { PresenceState } from "../../lib/tickets/domain/presence";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import type { TemplateMergeContext } from "../../lib/tickets/domain/template-merge";
import { TicketConversationSection } from "./ticket-conversation-composer";

const POLL_MS = 5_000;
// Below PRESENCE_TTL_MS (20s) so a viewer or drafter never drops off mid-session.
const HEARTBEAT_MS = 10_000;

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

  const stateRef = useRef<PresenceState>("VIEWING");

  useEffect(() => {
    stateRef.current = "VIEWING";
    void postTicketPresence(ticketId, "VIEWING");
    const timer = window.setInterval(() => {
      void sync();
    }, POLL_MS);
    const heartbeat = window.setInterval(() => {
      if (!document.hidden) {
        void postTicketPresence(ticketId, stateRef.current);
      }
    }, HEARTBEAT_MS);
    const onVisibility = () => {
      if (!document.hidden) {
        void postTicketPresence(ticketId, stateRef.current);
      }
      void sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [sync, ticketId]);

  const notifyDraftActivity = useCallback(
    (draft: string) => {
      const next: PresenceState = draft.trim() ? "REPLYING" : "VIEWING";
      if (next === stateRef.current) {
        return;
      }
      stateRef.current = next;
      void postTicketPresence(ticketId, next);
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
  outboundEmailEnabled,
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
  outboundEmailEnabled: boolean;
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
        outboundEmailEnabled={outboundEmailEnabled}
        replyBlocked={replyBlocked}
        suggestedReply={suggestedReply}
        templates={templates}
        ticketId={ticketId}
        ticketStatus={ticketStatus}
      />
    </>
  );
}
