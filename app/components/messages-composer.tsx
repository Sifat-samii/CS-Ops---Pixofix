"use client";

import { useActionState, useMemo, useRef, useState } from "react";

import { sendMessageAction, type MessageActionState } from "../(protected)/messages/actions";
import { MAX_MESSAGE_CHARS, parseMentions } from "../../lib/messages/domain";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
} from "../../lib/storage/types";
import { FormError } from "./form-error";
import { FIELD_CLASS } from "./messages-timeline";
import { PendingButton } from "./pending-button";

const emptyState: MessageActionState = {};

export type MessagesComposerPerson = {
  id: string;
  name: string;
  employeeId: string;
};

export type MessagesQuoteDraft = {
  messageId: string;
  snippet: string;
};

export function MessagesComposer({
  allowAll,
  conversationId,
  memberCount,
  onSent,
  parentId,
  people,
  quoted,
  onClearQuote,
  readOnly,
}: {
  allowAll: boolean;
  conversationId: string;
  memberCount: number;
  onClearQuote: () => void;
  onSent: () => void;
  parentId?: string;
  people: MessagesComposerPerson[];
  quoted: MessagesQuoteDraft | null;
  readOnly: boolean;
}) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | undefined>();
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mentionOptions = useMemo(() => {
    const query = mentionQuery.toLowerCase();
    const peopleHits = people.filter((person) => {
      if (query.length === 0) {
        return true;
      }
      return (
        person.name.toLowerCase().includes(query) ||
        person.employeeId.toLowerCase().includes(query)
      );
    });
    const options: Array<{ id: string; label: string; insert: string }> = [];
    if (allowAll && "all".startsWith(query)) {
      options.push({ id: "all", label: "@all", insert: "@all" });
    }
    for (const person of peopleHits) {
      options.push({
        id: person.id,
        label: `${person.name} · ${person.employeeId}`,
        insert: `@${person.employeeId}`,
      });
    }
    return options;
  }, [allowAll, mentionQuery, people]);

  const [state, action, pending] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      formData.delete("files");
      for (const file of files) {
        formData.append("files", file);
      }
      const nextBody = String(formData.get("body") ?? "");
      if (allowAll && memberCount >= 6) {
        const parsed = parseMentions({
          body: nextBody,
          members: people,
          allowAll: true,
        });
        if (
          parsed.mentionAll &&
          !window.confirm("Notify everyone in this channel?")
        ) {
          return previous;
        }
      }
      const mentions = parseMentions({
        body: nextBody,
        members: people,
        allowAll: allowAll && !parentId,
      });
      formData.delete("mentionedUserIds");
      for (const userId of mentions.userIds) {
        formData.append("mentionedUserIds", userId);
      }
      const result = await sendMessageAction(previous, formData);
      if (!result.error) {
        setBody("");
        setFiles([]);
        setFileError(undefined);
        onClearQuote();
        onSent();
      }
      return result;
    },
    emptyState,
  );

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    const accepted: File[] = [];
    for (const file of incoming) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setFileError("Attachment exceeds the allowed size");
        continue;
      }
      if (
        !ALLOWED_ATTACHMENT_MIME_TYPES.includes(
          file.type as (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number],
        )
      ) {
        setFileError("That file type cannot be attached.");
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length > 0) {
      setFiles((current) => [...current, ...accepted]);
      if (incoming.every((file) => accepted.includes(file))) {
        setFileError(undefined);
      }
    }
  }

  function insertMention(insert: string) {
    const textarea = textareaRef.current;
    const value = body;
    const cursor = textarea?.selectionStart ?? value.length;
    const before = value.slice(0, cursor);
    const after = value.slice(cursor);
    const replaced = before.replace(/(^|\s)@[a-zA-Z0-9._-]*$/, `$1${insert} `);
    setBody(`${replaced}${after}`);
    setMentionOpen(false);
    textarea?.focus();
  }

  function onBodyChange(value: string, cursor: number) {
    setBody(value);
    const before = value.slice(0, cursor);
    const match = /(?:^|\s)@([a-zA-Z0-9._-]*)$/.exec(before);
    if (match) {
      setMentionQuery(match[1] ?? "");
      setMentionOpen(true);
      setActiveIndex(0);
      return;
    }
    setMentionOpen(false);
  }

  if (readOnly) {
    return (
      <p className="px-4 py-3 text-sm text-muted">
        This channel is archived. Sending is turned off.
      </p>
    );
  }

  const disabled = pending || (body.trim().length === 0 && files.length === 0);

  return (
    <form
      action={action}
      className="space-y-2 p-3"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.files.length > 0) {
          addFiles(event.dataTransfer.files);
        }
      }}
    >
      <input name="conversationId" type="hidden" value={conversationId} />
      {parentId ? <input name="parentId" type="hidden" value={parentId} /> : null}
      {quoted ? (
        <>
          <input name="quotedMessageId" type="hidden" value={quoted.messageId} />
          <div className="flex items-center justify-between gap-2 rounded-md bg-white/5 px-2 py-1.5 text-xs">
            <p className="min-w-0 truncate text-muted">
              Quote: {quoted.snippet}
            </p>
            <button
              aria-label="Clear quote"
              className="shrink-0 text-muted hover:text-[var(--text-primary)]"
              onClick={onClearQuote}
              type="button"
            >
              Clear
            </button>
          </div>
        </>
      ) : null}
      <div className="relative">
        <label className="sr-only" htmlFor={`message-body-${conversationId}-${parentId ?? "root"}`}>
          Write a message
        </label>
        <textarea
          className={`${FIELD_CLASS} min-h-[4.5rem] resize-y`}
          disabled={pending}
          id={`message-body-${conversationId}-${parentId ?? "root"}`}
          maxLength={MAX_MESSAGE_CHARS}
          name="body"
          onChange={(event) =>
            onBodyChange(event.target.value, event.target.selectionStart)
          }
          onKeyDown={(event) => {
            if (mentionOpen && mentionOptions.length > 0) {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) => (index + 1) % mentionOptions.length);
                return;
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex(
                  (index) =>
                    (index - 1 + mentionOptions.length) % mentionOptions.length,
                );
                return;
              }
              if (event.key === "Enter" || event.key === "Tab") {
                event.preventDefault();
                insertMention(mentionOptions[activeIndex]?.insert ?? "");
                return;
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setMentionOpen(false);
                return;
              }
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!disabled) {
                event.currentTarget.form?.requestSubmit();
              }
            }
          }}
          placeholder="Write a message"
          ref={textareaRef}
          rows={3}
          value={body}
        />
        {mentionOpen && mentionOptions.length > 0 ? (
          <ul
            className="absolute bottom-full z-20 mb-1 max-h-40 w-full overflow-y-auto rounded-lg border border-border bg-elevated p-1 shadow-lg"
            role="listbox"
          >
            {mentionOptions.map((option, index) => (
              <li key={option.id}>
                <button
                  aria-selected={index === activeIndex}
                  className={`w-full rounded-md px-2 py-1.5 text-left text-sm ${
                    index === activeIndex ? "bg-white/10" : ""
                  }`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    insertMention(option.insert);
                  }}
                  role="option"
                  type="button"
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {files.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {files.map((file, index) => (
            <li
              className="rounded-md bg-white/5 px-2 py-1 text-[11px] text-muted"
              key={`${file.name}-${index}`}
            >
              {file.name}
              <button
                aria-label={`Remove ${file.name}`}
                className="ml-2"
                onClick={() =>
                  setFiles((current) => current.filter((_, item) => item !== index))
                }
                type="button"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="sr-only"
          multiple
          onChange={(event) => {
            if (event.target.files) {
              addFiles(event.target.files);
              event.target.value = "";
            }
          }}
          ref={fileInputRef}
          type="file"
        />
        <button
          className="ui-btn px-3 py-2"
          disabled={pending}
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          Attach
        </button>
        <PendingButton disabled={disabled} pendingLabel="Sending…">
          Send
        </PendingButton>
        <p className="text-[11px] text-muted">Drop files to attach</p>
      </div>
      <FormError message={fileError ?? state.error} />
    </form>
  );
}
