"use client";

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
  requestMessageDownloadAction,
  toggleReactionAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";

export const REACTION_EMOJI = ["👍", "👎", "✅", "👀", "🎉", "❤️"] as const;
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
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

export function snippetOf(message: MessagesUiMessage): string {
  if (message.deleted) {
    return TOMBSTONE_COPY;
  }
  const text = message.body.trim();
  if (text.length === 0) {
    return message.attachments[0]?.fileName ?? "Message";
  }
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

export function linkifyBody(body: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(https?:\/\/\S+)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(body)) !== null) {
    if (match.index > last) {
      nodes.push(body.slice(last, match.index));
    }
    const href = match[1];
    nodes.push(
      <a
        className="text-accent underline-offset-2 hover:underline"
        href={href}
        key={`link-${key}`}
        rel="noreferrer"
        target="_blank"
      >
        {href}
      </a>,
    );
    key += 1;
    last = match.index + href.length;
  }
  if (last < body.length) {
    nodes.push(body.slice(last));
  }
  return nodes.length > 0 ? nodes : [body];
}

export function MessagesSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="space-y-3 p-4" role="status">
      <span className="sr-only">{label}</span>
      <div className="h-5 w-40 animate-pulse rounded bg-white/10" />
      <div className="h-16 animate-pulse rounded bg-white/5" />
      <div className="h-16 animate-pulse rounded bg-white/5" />
      <div className="h-12 w-2/3 animate-pulse rounded bg-white/5" />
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
  archived,
  canManageChannels,
  composer,
  conversationId,
  conversationType,
  error,
  highlightMessageId,
  loading,
  messages,
  onArchive,
  onForward,
  onOpenThread,
  onQuote,
  onRetry,
  title,
  viewerId,
  viewerRole,
}: {
  archived: boolean;
  canManageChannels: boolean;
  composer: ReactNode;
  conversationId: string;
  conversationType: "CHANNEL" | "DIRECT";
  error?: string;
  highlightMessageId?: string;
  loading: boolean;
  messages: MessagesUiMessage[];
  onArchive: () => void;
  onForward: (message: MessagesUiMessage) => void;
  onOpenThread: (rootId: string) => void;
  onQuote: (message: MessagesUiMessage) => void;
  onRetry: () => void;
  title: string;
  viewerId: string;
  viewerRole: "ADMIN" | "CS_EXECUTIVE";
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const scrolledHighlightRef = useRef<string | undefined>(undefined);
  const [showJump, setShowJump] = useState(false);
  const roots = messages.filter((message) => message.parentId == null);
  const replyCounts = countReplies(messages);
  const readOnly = archived && conversationType === "CHANNEL";
  const empty = !loading && roots.length === 0;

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
    <div className="ui-panel flex min-h-[24rem] min-w-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold tracking-tight">{title}</h2>
          {readOnly ? (
            <p className="mt-1 text-xs text-muted">This channel is archived.</p>
          ) : null}
        </div>
        {canManageChannels && conversationType === "CHANNEL" && !archived ? (
          <ArchiveChannelButton conversationId={conversationId} onArchived={onArchive} />
        ) : null}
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
          <p className="px-4 py-6 text-sm text-muted">No messages yet</p>
        ) : (
          <ol className="space-y-1 px-3 py-3">
            {roots.map((message, index) => {
              const previous = roots[index - 1];
              const showDate =
                !previous || dhakaDayKey(previous.createdAt) !== dhakaDayKey(message.createdAt);
              return (
                <li key={message.id}>
                  {showDate ? (
                    <p className="px-2 py-2 text-center text-[11px] font-medium text-muted">
                      {dhakaDayLabel(message.createdAt)}
                    </p>
                  ) : null}
                  <MessageItem
                    allowThread={conversationType === "CHANNEL"}
                    highlighted={message.id === highlightMessageId}
                    message={message}
                    onForward={onForward}
                    onOpenThread={onOpenThread}
                    onQuote={onQuote}
                    readOnly={readOnly}
                    replyCount={replyCounts.get(message.id) ?? message.replyCount}
                    viewerId={viewerId}
                    viewerRole={viewerRole}
                  />
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {showJump ? (
        <div className="flex shrink-0 justify-center border-t border-border py-2">
          <button className="ui-btn px-3 py-1.5 text-xs" onClick={jumpToLatest} type="button">
            New messages
          </button>
        </div>
      ) : null}
      <div className="shrink-0 border-t border-border">{composer}</div>
    </div>
  );
}

export function MessageItem({
  allowThread,
  highlighted,
  message,
  onForward,
  onOpenThread,
  onQuote,
  readOnly,
  replyCount,
  threadPane,
  viewerId,
  viewerRole,
}: {
  allowThread: boolean;
  highlighted: boolean;
  message: MessagesUiMessage;
  onForward: (message: MessagesUiMessage) => void;
  onOpenThread: (rootId: string) => void;
  onQuote: (message: MessagesUiMessage) => void;
  readOnly: boolean;
  replyCount: number;
  threadPane?: boolean;
  viewerId: string;
  viewerRole: "ADMIN" | "CS_EXECUTIVE";
}) {
  const [editing, setEditing] = useState(false);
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
      className={`group rounded-lg px-2 py-2 ${
        highlighted ? "ring-1 ring-accent/70 bg-accent/10" : "hover:bg-white/5"
      }`}
      id={`message-${message.id}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium">
          {message.authorName}{" "}
          <span className="font-normal text-muted">{message.authorEmployeeId}</span>
        </p>
        <time className="shrink-0 text-[11px] text-muted" dateTime={message.createdAt}>
          {dhakaTimeLabel(message.createdAt)}
        </time>
      </div>
      {message.forwardedFromId ? (
        <p className="mt-1 text-[11px] text-muted">Forwarded from another conversation</p>
      ) : null}
      {message.quoted ? (
        <blockquote className="mt-2 rounded-md border-l-2 border-accent/50 bg-white/5 px-2 py-1 text-xs text-muted">
          <span className="font-medium text-[var(--text-primary)]">
            {message.quoted.authorName}
          </span>
          {": "}
          {message.quoted.deleted ? TOMBSTONE_COPY : message.quoted.body}
        </blockquote>
      ) : null}
      {message.deleted ? (
        <p className="mt-2 text-sm italic text-muted">{TOMBSTONE_COPY}</p>
      ) : editing ? (
        <EditMessageForm
          body={message.body}
          messageId={message.id}
          onClose={() => setEditing(false)}
        />
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-sm">
          {linkifyBody(message.body)}
          {message.edited ? <span className="ml-2 text-[11px] text-muted">(edited)</span> : null}
        </p>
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
        <ul className="mt-2 flex flex-wrap gap-1">
          {message.reactions.map((reaction) => (
            <li key={reaction.emoji}>
              <button
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  reaction.mine
                    ? "border-accent/40 bg-accent/15"
                    : "border-border bg-white/5"
                }`}
                disabled={!canReact}
                onClick={() => {
                  void toggleEmoji(message.id, reaction.emoji);
                }}
                type="button"
              >
                {reaction.emoji} {reaction.count}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {showThreadAction ? (
          <button
            className="ui-btn px-2 py-1 text-[11px]"
            onClick={() => onOpenThread(message.parentId ?? message.id)}
            type="button"
          >
            Reply in thread
          </button>
        ) : null}
        {!readOnly ? (
          <button
            className="ui-btn px-2 py-1 text-[11px]"
            onClick={() => onQuote(message)}
            type="button"
          >
            Quote
          </button>
        ) : null}
        <button
          className="ui-btn px-2 py-1 text-[11px]"
          onClick={() => onForward(message)}
          type="button"
        >
          Forward
        </button>
        {canEdit ? (
          <button
            className="ui-btn px-2 py-1 text-[11px]"
            onClick={() => setEditing(true)}
            type="button"
          >
            Edit
          </button>
        ) : null}
        {canDelete ? <DeleteMessageButton messageId={message.id} /> : null}
        {canReact
          ? REACTION_EMOJI.map((emoji) => (
              <button
                aria-label={`Add reaction ${emoji}`}
                className="rounded-md px-1.5 py-0.5 text-sm hover:bg-white/10"
                key={emoji}
                onClick={() => {
                  void toggleEmoji(message.id, emoji);
                }}
                type="button"
              >
                {emoji}
              </button>
            ))
          : null}
        {canReact ? <ExtraReactionInput messageId={message.id} /> : null}
      </div>
      {allowThread && !threadPane && replyCount > 0 ? (
        <button
          className="mt-2 text-xs font-medium text-accent"
          onClick={() => onOpenThread(message.id)}
          type="button"
        >
          {replyCount} {replyCount === 1 ? "reply" : "replies"}
        </button>
      ) : null}
    </article>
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

async function toggleEmoji(messageId: string, emoji: string) {
  const formData = new FormData();
  formData.set("messageId", messageId);
  formData.set("emoji", emoji);
  await toggleReactionAction({}, formData);
}

function ExtraReactionInput({ messageId }: { messageId: string }) {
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
        void toggleEmoji(messageId, next);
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
}: {
  body: string;
  messageId: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await editMessageAction(previous, formData);
      if (!result.error) {
        onClose();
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
      <textarea
        className={FIELD_CLASS}
        defaultValue={body}
        disabled={pending}
        id={`edit-${messageId}`}
        maxLength={8000}
        name="body"
        required
        rows={3}
      />
      <div className="flex gap-2">
        <PendingButton pendingLabel="Saving…">Save</PendingButton>
        <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
          Cancel
        </button>
      </div>
      <FormError message={state.error} />
    </form>
  );
}

function DeleteMessageButton({ messageId }: { messageId: string }) {
  const [, action] = useActionState(deleteMessageAction, {});
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("Delete this message?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="messageId" type="hidden" value={messageId} />
      <PendingButton
        className="ui-btn px-2 py-1 text-[11px]"
        pendingLabel="Deleting…"
      >
        Delete
      </PendingButton>
    </form>
  );
}

function ArchiveChannelButton({
  conversationId,
  onArchived,
}: {
  conversationId: string;
  onArchived: () => void;
}) {
  const [state, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await archiveChannelAction(previous, formData);
      if (!result.error) {
        onArchived();
      }
      return result;
    },
    {},
  );
  return (
    <form
      action={action}
      className="shrink-0"
      onSubmit={(event) => {
        if (!window.confirm("Archive this channel?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="conversationId" type="hidden" value={conversationId} />
      <PendingButton
        className="ui-btn px-3 py-1.5 text-xs"
        pendingLabel="Archiving…"
      >
        Archive channel
      </PendingButton>
      <FormError message={state.error} />
    </form>
  );
}

function MessageAttachmentChip({
  attachment,
}: {
  attachment: MessagesUiMessage["attachments"][number];
}) {
  const isImage =
    attachment.mimeType === "image/png" || attachment.mimeType === "image/jpeg";
  const [state, action] = useActionState(requestMessageDownloadAction, {});
  const [previewUrl, setPreviewUrl] = useState<string | undefined>();
  const [previewError, setPreviewError] = useState<string | undefined>();
  const [previewLoading, setPreviewLoading] = useState(isImage);

  useEffect(() => {
    if (!isImage) {
      return;
    }
    let cancelled = false;
    const formData = new FormData();
    formData.set("attachmentId", attachment.id);
    void requestMessageDownloadAction({}, formData).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.downloadUrl) {
        setPreviewUrl(result.downloadUrl);
        setPreviewError(undefined);
      } else {
        setPreviewError(result.error ?? "Could not load preview.");
      }
      setPreviewLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [attachment.id, isImage]);

  const imageUrl = previewUrl ?? (isImage ? state.downloadUrl : undefined);
  const error = previewError ?? state.error;

  return (
    <form action={action} className="rounded-md bg-white/5 px-2 py-2">
      <input name="attachmentId" type="hidden" value={attachment.id} />
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={attachment.fileName}
          className="mb-2 max-h-48 rounded-md"
          src={imageUrl}
        />
      ) : isImage && previewLoading ? (
        <div
          aria-busy="true"
          className="mb-2 h-32 max-h-48 animate-pulse rounded-md bg-white/10"
          role="status"
        >
          <span className="sr-only">Loading preview</span>
        </div>
      ) : (
        <p className="text-xs text-muted">{attachment.fileName}</p>
      )}
      <PendingButton
        className="ui-btn mt-1 px-2 py-1 text-[11px]"
        pendingLabel="Preparing…"
      >
        Download
      </PendingButton>
      {error ? (
        <p className="mt-1 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
