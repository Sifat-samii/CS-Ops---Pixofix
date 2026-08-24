"use client";

import {
  Forward,
  FileText,
  Hash,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Quote,
  Smile,
  Trash2,
  Users,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useActionState } from "react";

import {
  archiveChannelAction,
  deleteMessageAction,
  editMessageAction,
  toggleReactionAction,
  updateChannelAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { MessageAttachmentChip } from "./messages-attachment-chip";
import { FormError } from "./form-error";
import { MessagesFormattedBody } from "./messages-formatted-body";
import { MessagesRichField } from "./messages-rich-textarea";
import { clearMessageDraft } from "./messages-text-editor-state";
import {
  MessagesChannelMembers,
  type ChannelMember,
} from "./messages-channel-members";
import {
  MessagesChannelTemplates,
  type ChannelTemplate,
} from "./messages-channel-templates";
import { PendingButton } from "./pending-button";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";
import { UserAvatar } from "./user-avatar";

export const REACTION_EMOJI = ["ðŸ‘", "ðŸ‘Ž", "âœ…", "ðŸ‘€", "ðŸŽ‰", "â¤ï¸"] as const;
export const TOMBSTONE_COPY = "This message was deleted";
export const FIELD_CLASS =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export type MessagesUiQuoted = {
  id: string;
  authorName: string;
  body: string;
  deleted: boolean;
};

export type MessagesUiMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  authorEmployeeId: string;
  body: string;
  parentId: string | null;
  quoted: MessagesUiQuoted | null;
  forwardedFromId: string | null;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  replyCount: number;
  reactions: Array<{ emoji: string; count: number; mine: boolean }>;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
};

export function mergeMessageViews(
  current: MessagesUiMessage[],
  incoming: MessagesUiMessage[],
): MessagesUiMessage[] {
  const map = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    map.set(message.id, message);
  }
  return [...map.values()].sort((left, right) => {
    const time = left.createdAt.localeCompare(right.createdAt);
    return time !== 0 ? time : left.id.localeCompare(right.id);
  });
}

export function dhakaDayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function dhakaDayLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function dhakaTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(new Date(iso));
}

export function relativeTimeLabel(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  const diffMs = Math.max(0, now - then);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return "Yesterday";
  }
  if (days < 7) {
    return `${days} days ago`;
  }
  return dhakaDayLabel(iso);
}

export function snippetOf(message: MessagesUiMessage): string {
  if (message.deleted) {
    return TOMBSTONE_COPY;
  }
  const text = message.body.trim();
  if (text.length === 0) {
    return message.attachments[0]?.fileName ?? "Message";
  }
  return text.length > 80 ? `${text.slice(0, 80)}â€¦` : text;
}

export function MessagesSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="space-y-4 px-5 py-6" role="status">
      <span className="sr-only">{label}</span>
      <div className="mx-auto h-6 w-36 animate-pulse rounded-full bg-hover-fill" />
      <div className="flex gap-3">
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-md bg-hover-fill" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-hover-fill" />
          <div className="h-12 animate-pulse rounded bg-hover-fill/70" />
        </div>
      </div>
      <div className="flex gap-3">
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-md bg-hover-fill" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-28 animate-pulse rounded bg-hover-fill" />
          <div className="h-8 w-2/3 animate-pulse rounded bg-hover-fill/70" />
        </div>
      </div>
    </div>
  );
}

function DateSeparator({ label }: { label: string }) {
  return (
    <div
      aria-hidden
      className="relative my-5 flex items-center gap-3 px-2 first:mt-2"
    >
      <div className="h-px min-w-0 flex-1 bg-border" />
      <span className="shrink-0 rounded-full border border-border bg-elevated px-3 py-0.5 text-[11px] font-semibold tracking-wide text-muted">
        {label}
      </span>
      <div className="h-px min-w-0 flex-1 bg-border" />
    </div>
  );
}

function ConversationEmptyState({ isChannel }: { isChannel: boolean }) {
  return (
    <div className="flex h-full min-h-[12rem] flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-accent/15 text-accent">
        <MessageSquare aria-hidden size={22} strokeWidth={1.75} />
      </div>
      <p className="text-sm font-medium text-text-primary">
        {isChannel ? "This channel is quiet" : "Say hello"}
      </p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
        {isChannel
          ? "Be the first to post an update, handoff note, or @mention."
          : "Send a direct message to start the conversation."}
      </p>
    </div>
  );
}

export function MessagesErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      className="flex items-start justify-between gap-3 border-b border-border px-4 py-2 text-sm text-danger"
      role="alert"
    >
      <p>{message}</p>
      <button className="ui-btn shrink-0 px-2 py-1 text-xs" onClick={onRetry} type="button">
        Retry
      </button>
    </div>
  );
}

export function MessagesTimeline({
  addMemberCandidates,
  archived,
  canManageChannels,
  channelMembers,
  channelTemplates,
  composer,
  conversationId,
  conversationType,
  directUserId,
  error,
  highlightMessageId,
  loading,
  messages,
  onArchive,
  onChannelMembersChange,
  onChannelTemplatesChange,
  onForward,
  onMutate,
  onOpenThread,
  onQuote,
  onRetry,
  title,
  viewerId,
  topic,
  viewerRole,
}: {
  addMemberCandidates?: ChannelMember[];
  archived: boolean;
  canManageChannels: boolean;
  channelMembers?: ChannelMember[];
  channelTemplates?: ChannelTemplate[];
  composer: ReactNode;
  conversationId: string;
  conversationType: "CHANNEL" | "DIRECT";
  directUserId?: string;
  error?: string;
  highlightMessageId?: string;
  loading: boolean;
  messages: MessagesUiMessage[];
  onArchive: () => void;
  onChannelMembersChange?: (members: ChannelMember[]) => void;
  onChannelTemplatesChange?: (templates: ChannelTemplate[]) => void;
  onForward: (message: MessagesUiMessage) => void;
  onMutate?: () => void;
  onOpenThread: (rootId: string) => void;
  onQuote: (message: MessagesUiMessage) => void;
  onRetry: () => void;
  title: string;
  viewerId: string;
  topic: string | null;
  viewerRole: "ADMIN" | "CS_EXECUTIVE";
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const scrolledHighlightRef = useRef<string | undefined>(undefined);
  const [showJump, setShowJump] = useState(false);
  const roots = messages.filter((message) => message.parentId == null);
  const replyCounts = countReplies(messages);
  const lastReplies = lastReplyByRoot(messages);
  const readOnly = archived && conversationType === "CHANNEL";
  const empty = !loading && roots.length === 0;
  const isChannel = conversationType === "CHANNEL";

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node || !stickRef.current) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    if (!highlightMessageId) {
      scrolledHighlightRef.current = undefined;
      return;
    }
    if (scrolledHighlightRef.current === highlightMessageId) {
      return;
    }
    const node = document.getElementById(`message-${highlightMessageId}`);
    if (!node) {
      return;
    }
    node.scrollIntoView({ block: "center" });
    scrolledHighlightRef.current = highlightMessageId;
  }, [highlightMessageId, messages]);

  function onScroll() {
    const node = scrollerRef.current;
    if (!node) {
      return;
    }
    const gap = node.scrollHeight - node.scrollTop - node.clientHeight;
    const nearBottom = gap < 96;
    stickRef.current = nearBottom;
    setShowJump(!nearBottom);
  }

  function jumpToLatest() {
    const node = scrollerRef.current;
    stickRef.current = true;
    setShowJump(false);
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-card">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/80 bg-elevated/20 px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {isChannel ? (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
              <Hash aria-hidden size={16} strokeWidth={2} />
            </span>
          ) : (
            <PresenceAvatar pipSize="sm" userId={directUserId ?? ""}>
              <UserAvatar className="h-8 w-8 rounded-full text-[10px] shadow-sm" name={title} userId={directUserId ?? ""} />
            </PresenceAvatar>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold tracking-tight text-text-primary">
              {title}
            </h2>
            <p className="truncate text-[11px] text-muted">
              {readOnly
                ? "Archived Â· read only"
                : isChannel && channelMembers
                  ? `${channelMembers.length} ${channelMembers.length === 1 ? "member" : "members"}`
                  : directUserId
                    ? <PresenceLabel fallback="Direct message" userId={directUserId} />
                    : "Direct message"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isChannel && onChannelMembersChange && onChannelTemplatesChange ? (
            <ChannelHeaderMenu
              addMemberCandidates={addMemberCandidates ?? []}
              archived={archived}
              canManageChannels={canManageChannels}
              channelMembers={channelMembers ?? []}
              channelTemplates={channelTemplates ?? []}
              conversationId={conversationId}
              onArchived={onArchive}
              title={title}
              topic={topic}
              onChannelMembersChange={onChannelMembersChange}
              onChannelTemplatesChange={onChannelTemplatesChange}
            />
          ) : null}
        </div>
      </header>
      {error ? <MessagesErrorBanner message={error} onRetry={onRetry} /> : null}
      <div
        className="relative min-h-0 flex-1 overflow-y-auto"
        onScroll={onScroll}
        ref={scrollerRef}
      >
        {loading && roots.length === 0 ? (
          <MessagesSkeleton label="Loading messages" />
        ) : empty ? (
          <ConversationEmptyState isChannel={isChannel} />
        ) : (
          <div className="w-full px-4 py-2 pb-4 sm:px-5">
            <ol>
            {roots.map((message, index) => {
              const previous = roots[index - 1];
              const showDate =
                !previous || dhakaDayKey(previous.createdAt) !== dhakaDayKey(message.createdAt);
              const compact =
                !showDate &&
                previous != null &&
                previous.authorId === message.authorId &&
                new Date(message.createdAt).getTime() -
                  new Date(previous.createdAt).getTime() <
                  5 * 60 * 1000;
              const replyCount = replyCounts.get(message.id) ?? message.replyCount;
              return (
                <li key={message.id}>
                  {showDate ? (
                    <DateSeparator label={dhakaDayLabel(message.createdAt)} />
                  ) : null}
                  <MessageItem
                    allowThread={isChannel}
                    compact={compact}
                    highlighted={message.id === highlightMessageId}
                    lastReply={lastReplies.get(message.id)}
                    message={message}
                    onForward={onForward}
                    onMutate={onMutate}
                    onOpenThread={onOpenThread}
                    onQuote={onQuote}
                    readOnly={readOnly}
                    replyCount={replyCount}
                    viewerId={viewerId}
                    viewerRole={viewerRole}
                  />
                </li>
              );
            })}
            </ol>
          </div>
        )}
        {showJump ? (
          <div className="pointer-events-none sticky bottom-3 flex justify-center px-4">
            <button
              className="pointer-events-auto rounded-full border border-border bg-elevated px-4 py-1.5 text-xs font-medium text-text-primary shadow-md transition-colors hover:bg-hover-fill"
              onClick={jumpToLatest}
              type="button"
            >
              â†“ New messages
            </button>
          </div>
        ) : null}
      </div>
      <div className="shrink-0 border-t border-border/80 bg-elevated/15">{composer}</div>
    </div>
  );
}

export function MessageItem({
  allowThread,
  compact = false,
  highlighted,
  lastReply,
  message,
  onForward,
  onMutate,
  onOpenThread,
  onQuote,
  readOnly,
  replyCount,
  threadPane,
  viewerId,
  viewerRole,
}: {
  allowThread: boolean;
  compact?: boolean;
  highlighted: boolean;
  lastReply?: MessagesUiMessage;
  message: MessagesUiMessage;
  onForward: (message: MessagesUiMessage) => void;
  onMutate?: () => void;
  onOpenThread: (rootId: string) => void;
  onQuote: (message: MessagesUiMessage) => void;
  readOnly: boolean;
  replyCount: number;
  threadPane?: boolean;
  viewerId: string;
  viewerRole: "ADMIN" | "CS_EXECUTIVE";
}) {
  const [editing, setEditing] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const canEdit = !readOnly && !message.deleted && message.authorId === viewerId;
  const canDelete =
    !readOnly &&
    !message.deleted &&
    (message.authorId === viewerId || viewerRole === "ADMIN");
  const canReact = !readOnly && !message.deleted;
  const showThreadAction =
    allowThread && !readOnly && (threadPane || message.parentId == null);

  return (
    <article
      className={`group/message relative rounded-md px-2 py-0.5 transition-colors duration-150 ${
        highlighted
          ? "bg-accent/10 ring-1 ring-inset ring-accent/40"
          : "hover:bg-hover-fill"
      } ${compact ? "mt-0.5" : "mt-3 first:mt-1"}`}
      id={`message-${message.id}`}
    >
      {!readOnly && !message.deleted && !editing ? (
        <MessageHoverToolbar
          canDelete={canDelete}
          canEdit={canEdit}
          canReact={canReact}
          message={message}
          onEdit={() => setEditing(true)}
          onForward={onForward}
          onMutate={onMutate}
          onOpenThread={showThreadAction ? onOpenThread : undefined}
          onQuote={onQuote}
          onToggleReactions={() => setReactionsOpen((open) => !open)}
          reactionsOpen={reactionsOpen}
          threadPane={threadPane}
        />
      ) : null}
      <div className={`relative flex items-start gap-3 ${compact ? "pl-11" : ""}`}>
        {compact ? (
          <time
            className="absolute left-0 top-0.5 w-10 text-right text-[10px] leading-none text-muted opacity-0 transition-opacity group-hover/message:opacity-100"
            dateTime={message.createdAt}
          >
            {dhakaTimeLabel(message.createdAt)}
          </time>
        ) : (
          <PresenceAvatar pipSize="sm" userId={message.authorId}>
            <UserAvatar className="h-9 w-9 rounded-full text-[11px] shadow-sm" name={message.authorName} size={36} userId={message.authorId} />
          </PresenceAvatar>
        )}
        <div className="min-w-0 flex-1 pb-1">
          {compact ? null : (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="text-[15px] font-bold leading-tight text-text-primary">
                {message.authorName}
              </p>
              <time
                className="text-[11px] text-muted"
                dateTime={message.createdAt}
              >
                {dhakaTimeLabel(message.createdAt)}
              </time>
            </div>
          )}
          {message.forwardedFromId ? (
            <p className="mt-1 text-[11px] text-muted">
              Forwarded from another conversation
            </p>
          ) : null}
          {message.quoted ? (
            <blockquote className="mt-2 rounded-md border border-border border-l-2 border-l-accent/50 bg-elevated/60 px-2.5 py-1.5 text-[13px] text-muted">
              <span className="font-semibold text-text-primary">
                {message.quoted.authorName}
              </span>
              {": "}
              {message.quoted.deleted ? (
                TOMBSTONE_COPY
              ) : (
                <MessagesFormattedBody body={message.quoted.body} />
              )}
            </blockquote>
          ) : null}
          {message.deleted ? (
            <p className={`text-[15px] italic text-muted ${compact ? "" : "mt-0.5"}`}>
              {TOMBSTONE_COPY}
            </p>
          ) : editing ? (
            <EditMessageForm
              body={message.body}
              messageId={message.id}
              onClose={() => setEditing(false)}
              onSaved={onMutate}
            />
          ) : (
            <div className={compact ? "mt-0" : "mt-0.5"}>
              <MessagesFormattedBody body={message.body} />
              {message.edited ? (
                <span className="ml-1.5 text-[11px] text-muted">(edited)</span>
              ) : null}
            </div>
          )}
          {!message.deleted && message.attachments.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {message.attachments.map((attachment) => (
                <li key={attachment.id}>
                  <MessageAttachmentChip attachment={attachment} />
                </li>
              ))}
            </ul>
          ) : null}
          {message.reactions.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {message.reactions.map((reaction) => (
                <li key={reaction.emoji}>
                  <button
                    className={`rounded-full border px-2 py-0.5 text-xs transition-colors ${
                      reaction.mine
                        ? "border-accent/50 bg-accent/20 text-text-primary"
                        : "border-border bg-elevated hover:bg-hover-fill"
                    }`}
                    disabled={!canReact}
                    onClick={() => {
                      void toggleEmoji(message.id, reaction.emoji, onMutate);
                    }}
                    type="button"
                  >
                    {reaction.emoji}{" "}
                    <span className="tabular-nums">{reaction.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {reactionsOpen && canReact ? (
            <div className="mt-2 flex flex-wrap items-center gap-1 rounded-md border border-border bg-elevated p-1.5">
              {REACTION_EMOJI.map((emoji) => (
                <button
                  aria-label={`Add reaction ${emoji}`}
                  className="rounded-md px-1.5 py-0.5 text-base transition-colors hover:bg-hover-fill"
                  key={emoji}
                  onClick={() => {
                    void toggleEmoji(message.id, emoji, onMutate);
                    setReactionsOpen(false);
                  }}
                  type="button"
                >
                  {emoji}
                </button>
              ))}
              <ExtraReactionInput messageId={message.id} onMutate={onMutate} />
            </div>
          ) : null}
          {allowThread && !threadPane && replyCount > 0 ? (
            <ThreadReplySummary
              count={replyCount}
              lastReply={lastReply}
              onOpen={() => onOpenThread(message.id)}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function MessageHoverToolbar({
  canDelete,
  canEdit,
  canReact,
  message,
  onEdit,
  onForward,
  onMutate,
  onOpenThread,
  onQuote,
  onToggleReactions,
  reactionsOpen,
  threadPane,
}: {
  canDelete: boolean;
  canEdit: boolean;
  canReact: boolean;
  message: MessagesUiMessage;
  onEdit: () => void;
  onForward: (message: MessagesUiMessage) => void;
  onMutate?: () => void;
  onOpenThread?: (rootId: string) => void;
  onQuote: (message: MessagesUiMessage) => void;
  onToggleReactions: () => void;
  reactionsOpen: boolean;
  threadPane?: boolean;
}) {
  return (
    <div
      className={`absolute -top-3 right-2 z-10 flex items-center gap-0.5 rounded-md border border-border bg-elevated p-0.5 shadow-sm transition-opacity ${
        reactionsOpen
          ? "opacity-100"
          : "opacity-100 sm:opacity-0 sm:group-hover/message:opacity-100 sm:group-focus-within/message:opacity-100"
      }`}
    >
      {canReact ? (
        <ToolbarIconButton
          active={reactionsOpen}
          ariaLabel="Add reaction"
          onClick={onToggleReactions}
        >
          <Smile aria-hidden size={15} strokeWidth={1.75} />
        </ToolbarIconButton>
      ) : null}
      {onOpenThread ? (
        <ToolbarIconButton
          ariaLabel="Reply in thread"
          onClick={() => onOpenThread(message.parentId ?? message.id)}
        >
          <MessageSquare aria-hidden size={15} strokeWidth={1.75} />
        </ToolbarIconButton>
      ) : null}
      {!threadPane ? (
        <ToolbarIconButton ariaLabel="Quote" onClick={() => onQuote(message)}>
          <Quote aria-hidden size={15} strokeWidth={1.75} />
        </ToolbarIconButton>
      ) : null}
      <ToolbarIconButton ariaLabel="Forward" onClick={() => onForward(message)}>
        <Forward aria-hidden size={15} strokeWidth={1.75} />
      </ToolbarIconButton>
      {canEdit ? (
        <ToolbarIconButton ariaLabel="Edit" onClick={onEdit}>
          <Pencil aria-hidden size={15} strokeWidth={1.75} />
        </ToolbarIconButton>
      ) : null}
      {canDelete ? (
        <DeleteMessageIconButton messageId={message.id} onDeleted={onMutate} />
      ) : null}
    </div>
  );
}

function ToolbarIconButton({
  active,
  ariaLabel,
  children,
  disabled,
  onClick,
}: {
  active?: boolean;
  ariaLabel: string;
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      aria-label={ariaLabel}
      aria-pressed={active}
      className={`rounded p-1.5 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "bg-hover-fill text-text-primary" : ""
      }`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ThreadReplySummary({
  count,
  lastReply,
  onOpen,
}: {
  count: number;
  lastReply?: MessagesUiMessage;
  onOpen: () => void;
}) {
  return (
    <button
      className="mt-2 flex max-w-full items-center gap-2 rounded-md py-1 pr-2 text-left transition-colors hover:bg-hover-fill"
      onClick={onOpen}
      type="button"
    >
      {lastReply ? (
        <UserAvatar className="h-5 w-5 rounded text-[8px]" name={lastReply.authorName} size={20} userId={lastReply.authorId} />
      ) : null}
      <span className="text-[13px] font-semibold text-accent">
        {count} {count === 1 ? "reply" : "replies"}
      </span>
      {lastReply ? (
        <span className="truncate text-[12px] text-muted">
          Last reply {relativeTimeLabel(lastReply.createdAt)}
        </span>
      ) : null}
    </button>
  );
}

function DeleteMessageIconButton({
  messageId,
  onDeleted,
}: {
  messageId: string;
  onDeleted?: () => void;
}) {
  const [, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await deleteMessageAction(previous, formData);
      if (!result.error) {
        onDeleted?.();
      }
      return result;
    },
    {},
  );
  return (
    <form
      action={action}
      className="inline"
      onSubmit={(event) => {
        if (!window.confirm("Delete this message?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="messageId" type="hidden" value={messageId} />
      <button
        aria-label="Delete message"
        className="rounded p-1.5 text-muted transition-colors hover:bg-danger/15 hover:text-danger"
        type="submit"
      >
        <Trash2 aria-hidden size={15} strokeWidth={1.75} />
      </button>
    </form>
  );
}

function countReplies(messages: MessagesUiMessage[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const message of messages) {
    if (!message.parentId) {
      continue;
    }
    counts.set(message.parentId, (counts.get(message.parentId) ?? 0) + 1);
  }
  return counts;
}

function lastReplyByRoot(messages: MessagesUiMessage[]): Map<string, MessagesUiMessage> {
  const latest = new Map<string, MessagesUiMessage>();
  for (const message of messages) {
    if (!message.parentId) {
      continue;
    }
    const existing = latest.get(message.parentId);
    if (!existing || message.createdAt > existing.createdAt) {
      latest.set(message.parentId, message);
    }
  }
  return latest;
}

async function toggleEmoji(
  messageId: string,
  emoji: string,
  onMutate?: () => void,
) {
  const formData = new FormData();
  formData.set("messageId", messageId);
  formData.set("emoji", emoji);
  const result = await toggleReactionAction({}, formData);
  if (!result.error) {
    onMutate?.();
  }
}

function ExtraReactionInput({
  messageId,
  onMutate,
}: {
  messageId: string;
  onMutate?: () => void;
}) {
  const [emoji, setEmoji] = useState("");
  return (
    <input
      aria-label="Add reaction"
      className="ui-field h-7 w-10 px-1 py-0 text-center text-sm"
      maxLength={8}
      onChange={(event) => setEmoji(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") {
          return;
        }
        event.preventDefault();
        const next = emoji.trim();
        if (next.length === 0) {
          return;
        }
        void toggleEmoji(messageId, next, onMutate);
        setEmoji("");
      }}
      placeholder="+"
      value={emoji}
    />
  );
}

function EditMessageForm({
  body,
  messageId,
  onClose,
  onSaved,
}: {
  body: string;
  messageId: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [draft, setDraft] = useState(body);
  const [state, action, pending] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await editMessageAction(previous, formData);
      if (!result.error) {
        clearMessageDraft(`edit:${messageId}`);
        onClose();
        onSaved?.();
      }
      return result;
    },
    {},
  );
  return (
    <form action={action} className="mt-2 space-y-2">
      <input name="messageId" type="hidden" value={messageId} />
      <label className="sr-only" htmlFor={`edit-${messageId}`}>
        Edit message
      </label>
      <MessagesRichField
        disabled={pending}
        draftKey={`edit:${messageId}`}
        id={`edit-${messageId}`}
        initialValue={body}
        maxLength={8000}
        name="body"
        onValueChange={setDraft}
      />
      <div className="flex gap-2">
        <PendingButton disabled={draft.trim().length === 0} pendingLabel="Savingâ€¦">
          Save
        </PendingButton>
        <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
          Cancel
        </button>
      </div>
      <FormError message={state.error} />
    </form>
  );
}

function ChannelHeaderMenu({
  addMemberCandidates,
  archived,
  canManageChannels,
  channelMembers,
  channelTemplates,
  conversationId,
  onArchived,
  title,
  topic,
  onChannelMembersChange,
  onChannelTemplatesChange,
}: {
  addMemberCandidates: ChannelMember[];
  archived: boolean;
  canManageChannels: boolean;
  channelMembers: ChannelMember[];
  channelTemplates: ChannelTemplate[];
  conversationId: string;
  onArchived: () => void;
  onChannelMembersChange: (members: ChannelMember[]) => void;
  title: string;
  topic: string | null;
  onChannelTemplatesChange: (templates: ChannelTemplate[]) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [state, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await archiveChannelAction(previous, formData);
      if (!result.error) {
        onArchived();
        setMenuOpen(false);
      }
      return result;
    },
    {},
  );
  const memberCount = channelMembers.length;
  const [updateState, updateAction] = useActionState(updateChannelAction, {});
  const templateCount = channelTemplates.length;
  const canArchive = canManageChannels && !archived;

  return (
    <>
      <div className="relative">
        <button
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Channel options"
          className="rounded-lg p-2 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary"
          onClick={() => setMenuOpen((value) => !value)}
          type="button"
        >
          <MoreHorizontal aria-hidden size={18} strokeWidth={1.75} />
        </button>
        {menuOpen ? (
          <>
            <button
              aria-label="Close menu"
              className="fixed inset-0 z-30 cursor-default"
              onClick={() => setMenuOpen(false)}
              type="button"
            />
            <div
              className="absolute top-full right-0 z-40 mt-1 min-w-[11rem] overflow-hidden rounded-lg border border-border bg-elevated py-1 shadow-lg"
              role="menu"
            >
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-hover-fill"
                onClick={() => {
                  setMenuOpen(false);
                  setDetailsOpen(true);
                }}
                role="menuitem"
                type="button"
              >
                <FileText aria-hidden className="h-4 w-4 text-muted" strokeWidth={1.75} />
                <span>Channel description</span>
              </button>
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-hover-fill"
                onClick={() => {
                  setMenuOpen(false);
                  setMembersOpen(true);
                }}
                role="menuitem"
                type="button"
              >
                <Users aria-hidden className="h-4 w-4 text-muted" strokeWidth={1.75} />
                <span>
                  Members
                  <span className="ml-1 text-muted">({memberCount})</span>
                </span>
              </button>
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-hover-fill"
                onClick={() => {
                  setMenuOpen(false);
                  setTemplatesOpen(true);
                }}
                role="menuitem"
                type="button"
              >
                <FileText aria-hidden className="h-4 w-4 text-muted" strokeWidth={1.75} />
                <span>
                  Templates
                  <span className="ml-1 text-muted">({templateCount})</span>
                </span>
              </button>
              {canArchive ? (
                <form
                  action={action}
                  onSubmit={(event) => {
                    if (!window.confirm("Archive this channel?")) {
                      event.preventDefault();
                      return;
                    }
                    setMenuOpen(false);
                  }}
                >
                  <input name="conversationId" type="hidden" value={conversationId} />
                  <PendingButton
                    className="w-full justify-start rounded-none border-0 bg-transparent px-3 py-2 text-left text-sm text-danger hover:bg-danger/10"
                    pendingLabel="Archivingâ€¦"
                  >
                    Archive channel
                  </PendingButton>
                </form>
              ) : null}
              {state.error ? (
                <p className="px-3 py-1.5 text-xs text-danger" role="alert">
                  {state.error}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
      {detailsOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4" onClick={() => setDetailsOpen(false)}>
          <div aria-modal="true" className="ui-panel w-full max-w-md p-6" onClick={(event) => event.stopPropagation()} role="dialog">
            <h2 className="text-lg font-semibold">Channel description</h2>
            <p className="mt-1 text-xs text-muted">{title}</p>
            {canManageChannels ? <form action={updateAction} className="mt-5 space-y-4"><input name="conversationId" type="hidden" value={conversationId} /><label className="block text-sm font-medium">Channel name<input className={`${FIELD_CLASS} mt-2`} defaultValue={title.replace(/^#/, "")} maxLength={80} name="name" required type="text" /></label><label className="block text-sm font-medium">Channel description<textarea className={`${FIELD_CLASS} mt-2`} defaultValue={topic ?? ""} maxLength={500} name="topic" rows={4} /></label><div className="flex justify-end gap-2"><button className="ui-btn px-3 py-2" onClick={() => setDetailsOpen(false)} type="button">Cancel</button><PendingButton pendingLabel="Saving…">Save changes</PendingButton></div><FormError message={updateState.error} /></form> : <p className="mt-5 whitespace-pre-wrap text-sm">{topic || "No channel description has been added."}</p>}
          </div>
        </div>
      ) : null}
      <MessagesChannelMembers
        addCandidates={addMemberCandidates}
        canManage={canManageChannels && !archived}
        conversationId={conversationId}
        members={channelMembers}
        onMembersChange={onChannelMembersChange}
        onOpenChange={setMembersOpen}
        open={membersOpen}
        showTrigger={false}
      />
      <MessagesChannelTemplates
        canManage={canManageChannels && !archived}
        conversationId={conversationId}
        onOpenChange={setTemplatesOpen}
        onTemplatesChange={onChannelTemplatesChange}
        open={templatesOpen}
        showTrigger={false}
        templates={channelTemplates}
      />
    </>
  );
}

