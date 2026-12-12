"use client";

import { MessageSquare } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { markReadAction } from "../(protected)/messages/actions";
import { MessagesComposer, type MessagesQuoteDraft } from "./messages-composer";
import type { ChannelMember } from "./messages-channel-members";
import type { ChannelTemplate } from "./messages-channel-templates";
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
  const [channelMembers, setChannelMembers] = useState<ChannelMember[]>([]);
  const [channelTemplates, setChannelTemplates] = useState<ChannelTemplate[]>([]);
  const railPullRef = useRef<() => void>(() => undefined);
  const syncPullRef = useRef<() => void>(() => undefined);

  const fallbackConversation =
    railItems.find((item) => item.unread) ??
    railItems.find((item) => item.type === "CHANNEL" && !item.archived) ??
    railItems.find((item) => item.type === "DIRECT");
  const activeConversationId = selectedId ?? fallbackConversation?.id;

  const selected = railItems.find((item) => item.id === activeConversationId);
  const peopleOptions = useMemo(
    () => people.filter((person) => person.id !== viewer.id),
    [people, viewer.id],
  );
  const memberAddCandidates = useMemo(
    () => [
      { id: viewer.id, name: viewer.name, employeeId: viewer.employeeId },
      ...people,
    ],
    [people, viewer.employeeId, viewer.id, viewer.name],
  );
  const mentionPeople = useMemo(() => {
    if (selected?.type === "DIRECT") {
      const other =
        channelMembers.find((person) => person.id !== viewer.id) ??
        peopleOptions.find((person) => person.name === selected.title);
      return other ? [other] : [];
    }
    return channelMembers.filter((person) => person.id !== viewer.id);
  }, [channelMembers, peopleOptions, selected, viewer.id]);
  const readOnly = Boolean(selected?.archived && selected.type === "CHANNEL");
  const openChannels = railItems.filter(
    (item) => item.type === "CHANNEL" && !item.archived,
  );
  const messages =
    timeline.conversationId === activeConversationId ? timeline.messages : [];
  const firstLoadFailed =
    timeline.conversationId === activeConversationId && Boolean(timeline.error);
  const messagesLoading = Boolean(
    activeConversationId && timeline.conversationId !== activeConversationId && !firstLoadFailed,
  );
  const syncError =
    timeline.conversationId === activeConversationId ? timeline.error : undefined;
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
    setChannelMembers([]);
    setChannelTemplates([]);
  }

  useEffect(() => {
    if (!activeConversationId) {
      return;
    }
    const params = new URLSearchParams();
    params.set("c", activeConversationId);
    if (highlightMessageId) {
      params.set("m", highlightMessageId);
    }
    router.replace(`?${params.toString()}`);
  }, [highlightMessageId, router, activeConversationId]);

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
    if (!activeConversationId) {
      syncPullRef.current = () => undefined;
      return;
    }

    const conversationId = activeConversationId;
    let cancelled = false;
    let cursor = { afterUpdatedAt: EPOCH_ISO, afterId: "" };
    let inFlight = false;
    let refreshQueued = false;
    const controller = new AbortController();
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    void markReadAction({}, formData);

    async function pullSync() {
      if (document.hidden || cancelled) {
        return;
      }
      if (inFlight) {
        refreshQueued = true;
        return;
      }
      inFlight = true;
      try {
        const params = new URLSearchParams({
          conversationId,
          afterUpdatedAt: cursor.afterUpdatedAt,
          afterId: cursor.afterId,
        });
        const response = await fetch(`/api/messages/sync?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Could not refresh messages.");
        }
        const data: unknown = await response.json();
        const parsed = parseSyncPayload(data);
        if (parsed == null || cancelled) {
          return;
        }
        setChannelMembers(parsed.members);
        setChannelTemplates(parsed.templates);
        setTimeline((current) => {
          const sameConversation = current.conversationId === conversationId;
          if (
            parsed.messages.length === 0 &&
            sameConversation &&
            current.error === undefined
          ) {
            return current;
          }
          return {
            conversationId,
            messages: mergeMessageViews(
              sameConversation ? current.messages : [],
              parsed.messages,
            ),
            error: undefined,
          };
        });
        if (parsed.messages.length > 0) {
          cursor = advanceSyncCursor(parsed.messages, cursor);
        }
      } catch {
        if (!cancelled) {
          setTimeline((current) => ({
            conversationId,
            messages:
              current.conversationId === conversationId ? current.messages : [],
            error: "Could not refresh messages.",
          }));
        }
      } finally {
        inFlight = false;
        if (refreshQueued && !cancelled) {
          refreshQueued = false;
          void pullSync();
        }
      }
    }

    syncPullRef.current = pullSync;
    void pullSync();
    const timer = window.setInterval(pullSync, SYNC_POLL_MS);
    document.addEventListener("visibilitychange", pullSync);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pullSync);
    };
  }, [activeConversationId]);

  useEffect(() => {
    if (!activeConversationId || !openThreadRoot) {
      return;
    }
    const formData = new FormData();
    formData.set("conversationId", activeConversationId);
    void markReadAction({}, formData);
  }, [openThreadRoot, activeConversationId]);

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

  const composer = activeConversationId ? (
    <MessagesComposer
      key={activeConversationId}
      allowAll={selected?.type === "CHANNEL"}
      conversationId={activeConversationId}
      onClearQuote={() => setQuoted(null)}
      onSent={() => {
        syncPullRef.current();
        railPullRef.current();
      }}
      people={mentionPeople}
      quoted={quoted}
      readOnly={readOnly}
      templates={selected?.type === "CHANNEL" ? channelTemplates : []}
    />
  ) : null;

  function onSearchHit(hit: MessagesSearchHit) {
    const conversation = railItems.find((item) => item.id === hit.conversationId);
    const threadId =
      hit.parentId && conversation?.type !== "DIRECT" ? hit.parentId : undefined;
    selectConversation(hit.conversationId, undefined, hit.messageId, threadId);
  }

  return (
    <section
      aria-labelledby="page-title"
      className="-m-4 flex min-h-0 flex-1 flex-col sm:-m-5"
    >
      <div
        className={`grid min-h-0 flex-1 overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_8px_30px_rgb(0_0_0_/_0.06)] ${
          openThreadRoot
            ? "lg:grid-cols-[16.5rem_minmax(0,1fr)_18rem]"
            : "lg:grid-cols-[16.5rem_minmax(0,1fr)]"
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
          onStarChange={(conversationId, starred, defaultStarred) => {
            setRailItems((current) =>
              current.map((item) =>
                item.id === conversationId
                  ? { ...item, starred, defaultStarred }
                  : item,
              ),
            );
          }}
          people={peopleOptions}
          rail={railItems}
          search={<MessagesSearch onSelectHit={onSearchHit} variant="rail" />}
          selectedId={activeConversationId}
          viewerId={viewer.id}
        />
        {activeConversationId && selected ? (
          <MessagesTimeline
            key={activeConversationId}
            addMemberCandidates={memberAddCandidates}
            archived={selected.archived}
            canManageChannels={canManageChannels}
            channelMembers={selected.type === "CHANNEL" ? channelMembers : undefined}
            channelTemplates={selected.type === "CHANNEL" ? channelTemplates : undefined}
            composer={composer}
            conversationId={selected.id}
            conversationType={selected.type}
            directUserId={selected.otherUserId ?? undefined}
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
            onChannelMembersChange={(members) => {
              setChannelMembers(members);
              railPullRef.current();
            }}
            onChannelTemplatesChange={(templates) => {
              setChannelTemplates(templates);
            }}
            onForward={setForwarding}
            onMutate={() => {
              syncPullRef.current();
              railPullRef.current();
            }}
            onOpenThread={openThread}
            onQuote={onQuote}
            onRetry={() => syncPullRef.current()}
            title={selected.title}
            topic={selected.topic}
            viewerId={viewer.id}
            viewerRole={viewer.role}
          />
        ) : activeConversationId ? (
          <div className="ui-panel min-h-[24rem] min-w-0">
            {messagesLoading ? (
              <MessagesSkeleton label="Loading messages" />
            ) : (
              <p className="p-4 text-sm text-muted">Loading conversation…</p>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-col items-center justify-center border-l border-border/80 bg-elevated/10 p-10 text-center">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
              <MessageSquare aria-hidden size={24} strokeWidth={1.5} />
            </div>
            <p className="text-base font-semibold text-text-primary">Select a conversation</p>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
              Pick a channel or direct message from the sidebar to read and reply.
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
            onMutate={() => {
              syncPullRef.current();
              railPullRef.current();
            }}
            onQuote={onQuote}
            onRetry={() => syncPullRef.current()}
            onSent={() => {
              syncPullRef.current();
              railPullRef.current();
            }}
            people={mentionPeople}
            quoted={null}
            readOnly={readOnly}
            templates={channelTemplates}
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

function parseSyncPayload(
  data: unknown,
): { messages: MessagesUiMessage[]; members: ChannelMember[]; templates: ChannelTemplate[] } | null {
  const messages = parseSyncMessages(data);
  if (messages == null) {
    return null;
  }
  if (!data || typeof data !== "object") {
    return { messages, members: [], templates: [] };
  }
  const rawMembers = "members" in data ? (data as { members: unknown }).members : [];
  const rawTemplates =
    "templates" in data ? (data as { templates: unknown }).templates : [];
  const members: ChannelMember[] = [];
  if (Array.isArray(rawMembers)) {
    for (const item of rawMembers) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as ChannelMember).id === "string" &&
        typeof (item as ChannelMember).name === "string" &&
        typeof (item as ChannelMember).employeeId === "string"
      ) {
        members.push(item as ChannelMember);
      }
    }
  }
  const templates: ChannelTemplate[] = [];
  if (Array.isArray(rawTemplates)) {
    for (const item of rawTemplates) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as ChannelTemplate).id === "string" &&
        typeof (item as ChannelTemplate).title === "string" &&
        typeof (item as ChannelTemplate).body === "string"
      ) {
        templates.push(item as ChannelTemplate);
      }
    }
  }
  return { messages, members, templates };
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
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : row.createdAt,
    replyCount: typeof row.replyCount === "number" ? row.replyCount : 0,
    reactions: Array.isArray(row.reactions) ? row.reactions : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
  };
}

function advanceSyncCursor(
  incoming: MessagesUiMessage[],
  cursor: { afterUpdatedAt: string; afterId: string },
): { afterUpdatedAt: string; afterId: string } {
  let next = cursor;
  for (const message of incoming) {
    const updatedAt = message.updatedAt;
    if (
      updatedAt > next.afterUpdatedAt ||
      (updatedAt === next.afterUpdatedAt && message.id > next.afterId)
    ) {
      next = { afterUpdatedAt: updatedAt, afterId: message.id };
    }
  }
  return next;
}


