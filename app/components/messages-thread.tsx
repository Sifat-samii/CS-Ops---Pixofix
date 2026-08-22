"use client";



import { X } from "lucide-react";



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

  onMutate,

  onQuote,

  onRetry,

  onSent,

  people,

  quoted,

  onClearQuote,

  readOnly,

  rootId,

  templates = [],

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

  onMutate?: () => void;

  onQuote: (message: MessagesUiMessage) => void;

  onRetry: () => void;

  onSent: () => void;

  people: Array<{ id: string; name: string; employeeId: string }>;

  quoted: MessagesQuoteDraft | null;

  readOnly: boolean;

  rootId: string;

  templates?: Array<{ id: string; title: string; body: string }>;

  viewerId: string;

  viewerRole: "ADMIN" | "CS_EXECUTIVE";

}) {

  const root = messages.find((message) => message.id === rootId);

  const replies = messages

    .filter((message) => message.parentId === rootId)

    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));



  return (
    <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-border/80 bg-card">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/80 bg-elevated/20 px-4 py-2.5">

        <div>

          <h2 className="text-[15px] font-bold tracking-tight text-text-primary">

            Thread

          </h2>

          <p className="mt-0.5 text-xs text-muted">

            {replies.length === 0

              ? "Replies stay in this pane"

              : `${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}

          </p>

        </div>

        <button

          aria-label="Close thread"

          className="rounded-md p-1.5 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary"

          onClick={onClose}

          type="button"

        >

          <X aria-hidden size={18} strokeWidth={1.75} />

        </button>

      </header>

      {error ? <MessagesErrorBanner message={error} onRetry={onRetry} /> : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">

        {loading && !root ? (

          <MessagesSkeleton label="Loading thread" />

        ) : !root ? (

          <p className="px-2 py-6 text-sm text-muted">Thread not found</p>

        ) : (

          <div className="space-y-1">

            <div className="rounded-lg border border-border bg-elevated/40 p-1">

              <MessageItem

                allowThread

                highlighted={root.id === highlightMessageId}

                message={root}

                onForward={onForward}

                onMutate={onMutate}

                onOpenThread={() => undefined}

                onQuote={onQuote}

                readOnly={readOnly}

                replyCount={replies.length}

                threadPane

                viewerId={viewerId}

                viewerRole={viewerRole}

              />

            </div>

            {replies.length === 0 ? (

              <p className="px-3 py-4 text-sm text-muted">No replies yet</p>

            ) : (

              <ol className="space-y-0 border-l border-border/80 pl-2">

                {replies.map((message, index) => {

                  const previous = replies[index - 1];

                  const compact =

                    previous != null &&

                    previous.authorId === message.authorId &&

                    new Date(message.createdAt).getTime() -

                      new Date(previous.createdAt).getTime() <

                      5 * 60 * 1000;

                  return (

                    <li key={message.id}>

                      <MessageItem

                        allowThread

                        compact={compact}

                        highlighted={message.id === highlightMessageId}

                        message={message}

                        onForward={onForward}

                        onMutate={onMutate}

                        onOpenThread={() => undefined}

                        onQuote={onQuote}

                        readOnly={readOnly}

                        replyCount={0}

                        threadPane

                        viewerId={viewerId}

                        viewerRole={viewerRole}

                      />

                    </li>

                  );

                })}

              </ol>

            )}

          </div>

        )}

      </div>

      {root ? (

        <div className="shrink-0 border-t border-border/80 bg-elevated/15">

          <MessagesComposer

            key={`${root.conversationId}-${rootId}`}

            allowAll={false}

            conversationId={root.conversationId}

            onClearQuote={onClearQuote}

            onSent={onSent}

            parentId={rootId}

            people={people}

            quoted={quoted}

            readOnly={readOnly}

            templates={templates}

          />

        </div>

      ) : null}

    </aside>

  );

}


