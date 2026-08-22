"use client";

import {
  MessageItem,
  MessagesErrorBanner,
  MessagesSkeleton,
  type MessagesUiMessage,
} from "./messages-timeline";
import { MessagesComposer, type MessagesQuoteDraft } from "./messages-composer";

export function MessagesThread({
  error,
  highlightMessageId,
  loading,
  messages,
  onClose,
  onForward,
  onQuote,
  onRetry,
  onSent,
  people,
  quoted,
  onClearQuote,
  readOnly,
  rootId,
  viewerId,
  viewerRole,
}: {
  error?: string;
  highlightMessageId?: string;
  loading: boolean;
  messages: MessagesUiMessage[];
  onClearQuote: () => void;
  onClose: () => void;
  onForward: (message: MessagesUiMessage) => void;
  onQuote: (message: MessagesUiMessage) => void;
  onRetry: () => void;
  onSent: () => void;
  people: Array<{ id: string; name: string; employeeId: string }>;
  quoted: MessagesQuoteDraft | null;
  readOnly: boolean;
  rootId: string;
  viewerId: string;
  viewerRole: "ADMIN" | "CS_EXECUTIVE";
}) {
  const root = messages.find((message) => message.id === rootId);
  const replies = messages
    .filter((message) => message.parentId === rootId)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

  return (
    <aside className="ui-panel flex min-h-[24rem] min-w-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Thread</h2>
          <p className="mt-1 text-xs text-muted">Replies stay in this pane</p>
        </div>
        <button
          aria-label="Close thread"
          className="ui-btn px-2 py-1 text-xs"
          onClick={onClose}
          type="button"
        >
          Close
        </button>
      </header>
      {error ? <MessagesErrorBanner message={error} onRetry={onRetry} /> : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {loading && !root ? (
          <MessagesSkeleton label="Loading thread" />
        ) : !root ? (
          <p className="px-1 py-4 text-sm text-muted">No messages yet</p>
        ) : (
          <div className="space-y-2">
            <MessageItem
              allowThread
              highlighted={root.id === highlightMessageId}
              message={root}
              onForward={onForward}
              onOpenThread={() => undefined}
              onQuote={onQuote}
              readOnly={readOnly}
              replyCount={replies.length}
              threadPane
              viewerId={viewerId}
              viewerRole={viewerRole}
            />
            {replies.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted">No replies yet</p>
            ) : (
              <ol className="space-y-1 border-l border-border pl-3">
                {replies.map((message) => (
                  <li key={message.id}>
                    <MessageItem
                      allowThread
                      highlighted={message.id === highlightMessageId}
                      message={message}
                      onForward={onForward}
                      onOpenThread={() => undefined}
                      onQuote={onQuote}
                      readOnly={readOnly}
                      replyCount={0}
                      threadPane
                      viewerId={viewerId}
                      viewerRole={viewerRole}
                    />
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
      {root ? (
        <div className="shrink-0 border-t border-border">
          <MessagesComposer
            key={`${root.conversationId}-${rootId}`}
            allowAll={false}
            conversationId={root.conversationId}
            memberCount={people.length + 1}
            onClearQuote={onClearQuote}
            onSent={onSent}
            parentId={rootId}
            people={people}
            quoted={quoted}
            readOnly={readOnly}
          />
        </div>
      ) : null}
    </aside>
  );
}
