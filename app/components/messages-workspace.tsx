"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { markReadAction } from "../(protected)/messages/actions";
import { MessagesComposer, type MessagesQuoteDraft } from "./messages-composer";
import { MessagesForward } from "./messages-forward";
import {
  MessagesRail,
  upsertRailItem,
  type MessagesRailItem,
  type MessagesRailPerson,
} from "./messages-rail";
import { MessagesSearch, type MessagesSearchHit } from "./messages-search";
import { MessagesThread } from "./messages-thread";
import {
  MessagesSkeleton,
  MessagesTimeline,
  mergeMessageViews,
  snippetOf,
  type MessagesUiMessage,
} from "./messages-timeline";
import { PageHeader } from "./page-header";

const EPOCH_ISO = "1970-01-01T00:00:00.000Z";
const RAIL_POLL_MS = 5000;
const SYNC_POLL_MS = 1000;

export type MessagesWorkspacePerson = MessagesRailPerson;

export type MessagesWorkspaceRailItem = MessagesRailItem;

export function MessagesWorkspace({
  canManageChannels,
  initialConversationId,
  initialMessageId,
  people,
  rail,
  viewer,
}: {
  canManageChannels: boolean;
  initialConversationId?: string;
  initialMessageId?: string;
  people: MessagesWorkspacePerson[];
  rail: MessagesWorkspaceRailItem[];
  viewer: {
    id: string;
    name: string;
    employeeId: string;
    role: "ADMIN" | "CS_EXECUTIVE";
  };
}) {
  const router = useRouter();
  const [railItems, setRailItems] = useState(rail);
  const [railError, setRailError] = useState<string | undefined>();
  const [selectedId, setSelectedId] = useState(initialConversationId);
  const [highlightMessageId, setHighlightMessageId] = useState(initialMessageId);
  const [timeline, setTimeline] = useState<{
    conversationId: string;
    messages: MessagesUiMessage[];
    error?: string;
  }>({ conversationId: "", messages: [] });
  const [threadRootId, setThreadRootId] = useState<string | undefined>();
  const [quoted, setQuoted] = useState<MessagesQuoteDraft | null>(null);
  const [forwarding, setForwarding] = useState<MessagesUiMessage | null>(null);
  const railPullRef = useRef<() => void>(() => undefined);
  const syncPullRef = useRef<() => void>(() => undefined);

  const fallbackConversation =
    railItems.find((item) => item.unread) ??
    railItems.find((item) => item.type === "CHANNEL" && !item.archived) ??
    railItems.find((item) => item.type === "DIRECT");
  if (!selectedId && fallbackConversation) {
    setSelectedId(fallbackConversation.id);
  }

  const selected = railItems.find((item) => item.id === selectedId);
  const peopleOptions = useMemo(
    () => people.filter((person) => person.id !== viewer.id),
    [people, viewer.id],
  );
  const mentionPeople = useMemo(() => {
    if (selected?.type === "DIRECT") {
      const other = peopleOptions.find((person) => person.name === selected.title);
      return other ? [other] : peopleOptions;
    }
    return peopleOptions;
  }, [peopleOptions, selected]);
  const memberCount = peopleOptions.length + 1;
  const readOnly = Boolean(selected?.archived && selected.type === "CHANNEL");
  const openChannels = railItems.filter(
    (item) => item.type === "CHANNEL" && !item.archived,
  );
  const messages =
    timeline.conversationId === selectedId ? timeline.messages : [];
  const firstLoadFailed =
    timeline.conversationId === selectedId && Boolean(timeline.error);
  const messagesLoading = Boolean(
    selectedId && timeline.conversationId !== selectedId && !firstLoadFailed,
  );
  const syncError =
    timeline.conversationId === selectedId ? timeline.error : undefined;
  const highlightedMessage = messages.find(
    (message) => message.id === highlightMessageId,
  );
  const threadFromHighlight =
    selected?.type === "CHANNEL" && highlightedMessage?.parentId
      ? highlightedMessage.parentId
      : undefined;
  const openThreadRoot = threadRootId ?? threadFromHighlight;

  function selectConversation(
    conversationId: string,
    item?: MessagesRailItem,
    messageId?: string,
    threadId?: string,
  ) {
    if (item) {
      setRailItems((current) => upsertRailItem(current, item));
    }
    setSelectedId(conversationId);
    setHighlightMessageId(messageId);
    setThreadRootId(threadId);
    setQuoted(null);
  }

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    const params = new URLSearchParams();
    params.set("c", selectedId);
    if (highlightMessageId) {
      params.set("m", highlightMessageId);
    }
    router.replace(`?${params.toString()}`);
  }, [highlightMessageId, router, selectedId]);

  useEffect(() => {
    let cancelled = false;

    async function pullRail() {
      if (document.hidden) {
        return;
      }
      try {
        const response = await fetch("/api/messages/rail", { cache: "no-store" });
        if (!response.ok) {
          throw new Error("Could not refresh conversations.");
        }
        const data: unknown = await response.json();
        if (!Array.isArray(data) || cancelled) {
          return;
        }
        setRailItems(data as MessagesRailItem[]);
        setRailError(undefined);
      } catch {
        if (!cancelled) {
          setRailError("Could not refresh conversations.");
        }
      }
    }

    railPullRef.current = pullRail;
    void pullRail();
    const timer = window.setInterval(pullRail, RAIL_POLL_MS);
    document.addEventListener("visibilitychange", pullRail);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pullRail);
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      syncPullRef.current = () => undefined;
      return;
    }

    const conversationId = selectedId;
    let cancelled = false;
    let cursor = { afterUpdatedAt: EPOCH_ISO, afterId: "" };
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    void markReadAction({}, formData);

    async function pullSync() {
      if (document.hidden || cancelled) {
        return;
      }
      try {
        const params = new URLSearchParams({
          conversationId,
          afterUpdatedAt: cursor.afterUpdatedAt,
          afterId: cursor.afterId,
        });
        const response = await fetch(`/api/messages/sync?${params.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error("Could not refresh messages.");
        }
        const data: unknown = await response.json();
        const incoming = parseSyncMessages(data);
        if (incoming == null || cancelled) {
          return;
        }
        setTimeline((current) => {
          const sameConversation = current.conversationId === conversationId;
          if (
            incoming.length === 0 &&
            sameConversation &&
            current.error === undefined
          ) {
            return current;
          }
          return {
            conversationId,
            messages: mergeMessageViews(
              sameConversation ? current.messages : [],
              incoming,
            ),
            error: undefined,
          };
        });
        cursor = {
          afterUpdatedAt: new Date(Date.now() - 1000).toISOString(),
          afterId: "",
        };
      } catch {
        if (!cancelled) {
          setTimeline((current) => ({
            conversationId,
            messages:
              current.conversationId === conversationId ? current.messages : [],
            error: "Could not refresh messages.",
          }));
        }
      }
    }

    syncPullRef.current = pullSync;
    void pullSync();
    const timer = window.setInterval(pullSync, SYNC_POLL_MS);
    document.addEventListener("visibilitychange", pullSync);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pullSync);
    };
  }, [selectedId]);

  function openThread(rootId: string) {
    if (selected?.type !== "CHANNEL") {
      return;
    }
    setThreadRootId(rootId);
  }

  function onQuote(message: MessagesUiMessage) {
    if (readOnly) {
      return;
    }
    setQuoted({ messageId: message.id, snippet: snippetOf(message) });
  }

  const composer = selectedId ? (
    <MessagesComposer
      key={selectedId}
      allowAll={selected?.type === "CHANNEL"}
      conversationId={selectedId}
      memberCount={memberCount}
      onClearQuote={() => setQuoted(null)}
      onSent={() => {
        syncPullRef.current();
        railPullRef.current();
      }}
      people={mentionPeople}
      quoted={quoted}
      readOnly={readOnly}
    />
  ) : null;

  function onSearchHit(hit: MessagesSearchHit) {
    const conversation = railItems.find((item) => item.id === hit.conversationId);
    const threadId =
      hit.parentId && conversation?.type !== "DIRECT" ? hit.parentId : undefined;
    selectConversation(hit.conversationId, undefined, hit.messageId, threadId);
  }

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={<MessagesSearch onSelectHit={onSearchHit} />}
        kicker="Workspace"
        subtitle="Company channels and direct messages."
        title="Messages"
        titleId="page-title"
      />
      <div
        className={`grid h-[calc(100vh-11rem)] min-h-[28rem] gap-4 ${
          openThreadRoot
            ? "lg:grid-cols-[16rem_minmax(0,1fr)_20rem]"
            : "lg:grid-cols-[16rem_minmax(0,1fr)]"
        }`}
      >
        <MessagesRail
          canManageChannels={canManageChannels}
          error={railError}
          loading={false}
          onRetry={() => railPullRef.current()}
          onSelect={(conversationId, item) =>
            selectConversation(conversationId, item)
          }
          people={peopleOptions}
          rail={railItems}
          selectedId={selectedId}
          viewerId={viewer.id}
        />
        {selectedId && selected ? (
          <MessagesTimeline
            key={selectedId}
            archived={selected.archived}
            canManageChannels={canManageChannels}
            composer={composer}
            conversationId={selected.id}
            conversationType={selected.type}
            error={syncError}
            highlightMessageId={highlightMessageId}
            loading={messagesLoading}
            messages={messages}
            onArchive={() => {
              setRailItems((current) =>
                current.map((item) =>
                  item.id === selected.id ? { ...item, archived: true } : item,
                ),
              );
              railPullRef.current();
            }}
            onForward={setForwarding}
            onOpenThread={openThread}
            onQuote={onQuote}
            onRetry={() => syncPullRef.current()}
            title={selected.title}
            viewerId={viewer.id}
            viewerRole={viewer.role}
          />
        ) : selectedId ? (
          <div className="ui-panel min-h-[24rem] min-w-0">
            {messagesLoading ? (
              <MessagesSkeleton label="Loading messages" />
            ) : (
              <p className="p-4 text-sm text-muted">Loading conversation…</p>
            )}
          </div>
        ) : (
          <div className="ui-panel flex min-h-[24rem] min-w-0 items-start p-4">
            <p className="text-sm text-muted">
              Open a channel or start a direct message.
            </p>
          </div>
        )}
        {openThreadRoot && selected?.type === "CHANNEL" ? (
          <MessagesThread
            key={openThreadRoot}
            error={syncError}
            highlightMessageId={highlightMessageId}
            loading={messagesLoading}
            messages={messages}
            onClearQuote={() => setQuoted(null)}
            onClose={() => {
              setThreadRootId(undefined);
              setHighlightMessageId(undefined);
            }}
            onForward={setForwarding}
            onQuote={onQuote}
            onRetry={() => syncPullRef.current()}
            onSent={() => {
              syncPullRef.current();
              railPullRef.current();
            }}
            people={mentionPeople}
            quoted={null}
            readOnly={readOnly}
            rootId={openThreadRoot}
            viewerId={viewer.id}
            viewerRole={viewer.role}
          />
        ) : null}
      </div>
      {forwarding ? (
        <MessagesForward
          channels={openChannels.map((item) => ({
            id: item.id,
            title: item.title,
          }))}
          messageId={forwarding.id}
          onClose={() => setForwarding(null)}
          onForwarded={(conversationId) => {
            setForwarding(null);
            selectConversation(conversationId);
            syncPullRef.current();
            railPullRef.current();
          }}
          people={peopleOptions}
        />
      ) : null}
    </section>
  );
}

function parseSyncMessages(data: unknown): MessagesUiMessage[] | null {
  if (!data || typeof data !== "object" || !("messages" in data)) {
    return null;
  }
  const raw = (data as { messages: unknown }).messages;
  if (!Array.isArray(raw)) {
    return null;
  }
  const parsedMessages: MessagesUiMessage[] = [];
  for (const item of raw) {
    const parsed = parseMessage(item);
    if (parsed) {
      parsedMessages.push(parsed);
    }
  }
  return parsedMessages;
}

function parseMessage(value: unknown): MessagesUiMessage | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const row = value as Partial<MessagesUiMessage>;
  if (
    typeof row.id !== "string" ||
    typeof row.conversationId !== "string" ||
    typeof row.authorId !== "string" ||
    typeof row.authorName !== "string" ||
    typeof row.createdAt !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    conversationId: row.conversationId,
    authorId: row.authorId,
    authorName: row.authorName,
    authorEmployeeId:
      typeof row.authorEmployeeId === "string" ? row.authorEmployeeId : "",
    body: typeof row.body === "string" ? row.body : "",
    parentId: typeof row.parentId === "string" ? row.parentId : null,
    quoted: row.quoted ?? null,
    forwardedFromId:
      typeof row.forwardedFromId === "string" ? row.forwardedFromId : null,
    edited: Boolean(row.edited),
    deleted: Boolean(row.deleted),
    createdAt: row.createdAt,
    replyCount: typeof row.replyCount === "number" ? row.replyCount : 0,
    reactions: Array.isArray(row.reactions) ? row.reactions : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
  };
}
