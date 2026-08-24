"use client";

import { AtSign, Paperclip, SendHorizontal, X } from "lucide-react";
import { useActionState, useMemo, useRef, useState } from "react";

import { sendMessageAction, type MessageActionState } from "../(protected)/messages/actions";
import {
  MAX_MESSAGE_CHARS,
  buildMentionOptions,
  detectActiveMention,
  matchChannelTemplates,
  parseMentions,
  replaceActiveMention,
} from "../../lib/messages/domain";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_MESSAGE_ATTACHMENT_BYTES,
} from "../../lib/storage/types";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";
import {
  MessagesRichTextarea,
  restoreTextareaSelection,
  runTextareaFormat,
} from "./messages-rich-textarea";
import {
  messageDraftKey,
  useRichTextEditor,
} from "./messages-text-editor-state";
import { MessagesMentionTypeahead } from "./messages-mention-typeahead";

const emptyState: MessageActionState = {};

function isSlashTemplateQuery(text: string): boolean {
  return /^\/[\w-]*$/u.test(text.trimStart());
}

export type MessagesComposerPerson = {
  id: string;
  name: string;
  employeeId: string;
};

export type MessagesQuoteDraft = {
  messageId: string;
  snippet: string;
};

export type MessagesComposerTemplate = {
  id: string;
  title: string;
  body: string;
};

export function MessagesComposer({
  allowAll,
  conversationId,
  onSent,
  parentId,
  people,
  quoted,
  onClearQuote,
  readOnly,
  templates = [],
}: {
  allowAll: boolean;
  conversationId: string;
  onClearQuote: () => void;
  onSent: () => void;
  parentId?: string;
  people: MessagesComposerPerson[];
  quoted: MessagesQuoteDraft | null;
  readOnly: boolean;
  templates?: MessagesComposerTemplate[];
}) {
  const draftKey = messageDraftKey(conversationId, parentId);
  const editor = useRichTextEditor({ draftKey });
  const body = editor.value;
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | undefined>();
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [templateOpen, setTemplateOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mentionOptions = useMemo(
    () =>
      buildMentionOptions({
        members: people,
        query: mentionQuery,
        allowAll: allowAll && !parentId,
      }),
    [allowAll, mentionQuery, parentId, people],
  );

  const templateOptions = useMemo(
    () => (mentionOpen ? [] : matchChannelTemplates(body, templates)),
    [body, mentionOpen, templates],
  );

  const templatePanelOpen = templateOpen && isSlashTemplateQuery(body);
  const typeaheadOpen = mentionOpen || templatePanelOpen;
  const typeaheadMode = mentionOpen ? "mention" : "template";
  const typeaheadCount =
    typeaheadMode === "mention" ? mentionOptions.length : templateOptions.length;

  const [state, action, pending] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      formData.delete("files");
      for (const file of files) {
        formData.append("files", file);
      }
      const nextBody = String(formData.get("body") ?? "");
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
        editor.reset("");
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
    if (files.length + incoming.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      setFileError(
        `A message can include at most ${MAX_ATTACHMENTS_PER_MESSAGE} attachments`,
      );
      return;
    }
    if (
      [...files, ...incoming].reduce((total, file) => total + file.size, 0) >
      MAX_MESSAGE_ATTACHMENT_BYTES
    ) {
      setFileError("The combined attachments exceed the allowed size");
      return;
    }
    const accepted: File[] = [];
    for (const file of incoming) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setFileError("Attachment exceeds the allowed size");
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
    const cursor = textarea?.selectionStart ?? body.length;
    const next = replaceActiveMention(body, cursor, insert);
    editor.update(next.value, next.cursor);
    setMentionOpen(false);
    setTemplateOpen(false);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(next.cursor, next.cursor);
    });
  }

  function insertAtMention() {
    const textarea = textareaRef.current;
    const value = body;
    const cursor = textarea?.selectionStart ?? value.length;
    const next = `${value.slice(0, cursor)}@${value.slice(cursor)}`;
    editor.update(next, cursor + 1);
    setMentionQuery("");
    setMentionOpen(true);
    setTemplateOpen(false);
    setActiveIndex(0);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(cursor + 1, cursor + 1);
    });
  }

  function insertTemplate(template: MessagesComposerTemplate) {
    editor.update(template.body, template.body.length);
    setTemplateOpen(false);
    setMentionOpen(false);
    textareaRef.current?.focus();
  }

  function onBodyChange(value: string, cursor: number, selectionEnd?: number) {
    editor.update(value, cursor, selectionEnd);
    const active = detectActiveMention(value, cursor);
    if (active) {
      setMentionQuery(active.query);
      setMentionOpen(true);
      setTemplateOpen(false);
      setActiveIndex(0);
      return;
    }
    setMentionOpen(false);
    if (isSlashTemplateQuery(value)) {
      setTemplateOpen(true);
      setActiveIndex(0);
      return;
    }
    const templateMatches = matchChannelTemplates(value, templates);
    if (templateMatches.length > 0) {
      setTemplateOpen(true);
      setActiveIndex(0);
      return;
    }
    setTemplateOpen(false);
  }

  function formatText(kind: Parameters<typeof runTextareaFormat>[0]) {
    runTextareaFormat(kind, body, onBodyChange, textareaRef, pending);
  }

  function handleUndo() {
    const entry = editor.undo();
    restoreTextareaSelection(textareaRef, entry);
  }

  function handleRedo() {
    const entry = editor.redo();
    restoreTextareaSelection(textareaRef, entry);
  }

  if (readOnly) {
    return (
      <p className="px-4 py-3 text-center text-sm text-muted">
        This channel is archived — sending is off.
      </p>
    );
  }

  const disabled = pending || (body.trim().length === 0 && files.length === 0);

  return (
    <form
      action={action}
      className="px-4 py-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.files.length > 0) {
          addFiles(event.dataTransfer.files);
        }
      }}
    >
      <input name="conversationId" type="hidden" value={conversationId} />
      {parentId ? <input name="parentId" type="hidden" value={parentId} /> : null}
      <div className="relative">
        {mentionOpen ? (
          <MessagesMentionTypeahead
            activeIndex={Math.min(activeIndex, Math.max(mentionOptions.length - 1, 0))}
            onPick={insertMention}
            options={mentionOptions}
          />
        ) : templatePanelOpen ? (
          templateOptions.length > 0 ? (
            <ul
              className="absolute bottom-full z-50 mb-1 max-h-44 w-full overflow-y-auto rounded-lg border border-border bg-elevated p-1 shadow-lg"
              role="listbox"
            >
              {templateOptions.map((template, index) => (
                <li key={template.id}>
                  <button
                    aria-selected={index === activeIndex}
                    className={`w-full rounded-md px-2.5 py-1.5 text-left text-sm ${
                      index === activeIndex ? "bg-hover-fill" : "hover:bg-hover-fill"
                    }`}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      insertTemplate(template);
                    }}
                    role="option"
                    type="button"
                  >
                    <span className="font-mono text-accent">/{template.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {template.body}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div
              className="absolute bottom-full z-50 mb-1 w-full rounded-lg border border-border bg-elevated p-3 shadow-lg"
              role="status"
            >
              <p className="text-sm text-muted">
                {templates.length === 0
                  ? "No templates in this channel yet."
                  : "No matching templates."}
              </p>
            </div>
          )
        ) : null}
        <div className="overflow-hidden rounded-xl border border-border/80 bg-elevated/80 shadow-sm backdrop-blur-sm transition-[border-color,box-shadow] focus-within:border-accent/35 focus-within:shadow-[0_0_0_3px_rgb(59_130_246_/_0.12)]">
        {quoted ? (
          <>
            <input name="quotedMessageId" type="hidden" value={quoted.messageId} />
            <div className="flex items-start justify-between gap-2 border-b border-border/70 bg-accent/[0.06] px-3 py-1.5">
              <p className="min-w-0 text-xs leading-relaxed">
                <span className="font-semibold text-accent">Quote</span>
                <span className="text-muted"> · {quoted.snippet}</span>
              </p>
              <button
                aria-label="Clear quote"
                className="shrink-0 rounded p-0.5 text-muted hover:bg-hover-fill hover:text-text-primary"
                onClick={onClearQuote}
                type="button"
              >
                <X aria-hidden size={14} />
              </button>
            </div>
          </>
        ) : null}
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
          <MessagesRichTextarea
            disabled={pending}
            footerEnd={
              <PendingButton
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-accent/90 disabled:opacity-40"
                disabled={disabled}
                pendingLabel="…"
              >
                <SendHorizontal aria-hidden size={16} strokeWidth={1.75} />
                <span className="hidden sm:inline">Send</span>
              </PendingButton>
            }
            footerStart={
              <>
                <button
                  aria-label="Attach file"
                  className="rounded p-1.5 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary disabled:opacity-55"
                  disabled={pending}
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                >
                  <Paperclip aria-hidden size={16} strokeWidth={1.75} />
                </button>
                <button
                  aria-label="Mention someone"
                  className="rounded p-1.5 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary disabled:opacity-55"
                  disabled={pending}
                  onClick={insertAtMention}
                  type="button"
                >
                  <AtSign aria-hidden size={16} strokeWidth={1.75} />
                </button>
              </>
            }
            id={`message-body-${conversationId}-${parentId ?? "root"}`}
            maxLength={MAX_MESSAGE_CHARS}
            minRows={parentId ? 2 : 3}
            name="body"
            onChange={onBodyChange}
            onFormat={formatText}
            onRedo={handleRedo}
            onUndo={handleUndo}
            onKeyDown={(event) => {
              const shortcut = editor.handleShortcutKeyDown(event, {
                onFormat: formatText,
                beforeDefault: (keyEvent) => {
                  if (typeaheadOpen) {
                    if (typeaheadCount > 0 && keyEvent.key === "ArrowDown") {
                      keyEvent.preventDefault();
                      setActiveIndex((index) => (index + 1) % typeaheadCount);
                      return true;
                    }
                    if (typeaheadCount > 0 && keyEvent.key === "ArrowUp") {
                      keyEvent.preventDefault();
                      setActiveIndex(
                        (index) => (index - 1 + typeaheadCount) % typeaheadCount,
                      );
                      return true;
                    }
                    if (
                      typeaheadCount > 0 &&
                      (keyEvent.key === "Enter" || keyEvent.key === "Tab")
                    ) {
                      keyEvent.preventDefault();
                      if (typeaheadMode === "mention") {
                        const picked = mentionOptions[activeIndex];
                        if (picked) {
                          insertMention(picked.insert);
                        }
                      } else {
                        const template = templateOptions[activeIndex];
                        if (template) {
                          insertTemplate(template);
                        }
                      }
                      return true;
                    }
                    if (keyEvent.key === "Escape") {
                      keyEvent.preventDefault();
                      setMentionOpen(false);
                      setTemplateOpen(false);
                      return true;
                    }
                  }
                  if (
                    keyEvent.key === "Enter" &&
                    !keyEvent.shiftKey &&
                    (keyEvent.ctrlKey || keyEvent.metaKey)
                  ) {
                    keyEvent.preventDefault();
                    if (!disabled) {
                      keyEvent.currentTarget.form?.requestSubmit();
                    }
                    return true;
                  }
                  return false;
                },
              });
              restoreTextareaSelection(textareaRef, shortcut);
              if (shortcut && shortcut !== "handled") {
                return;
              }
              if (typeaheadOpen) {
                return;
              }
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (!disabled) {
                  event.currentTarget.form?.requestSubmit();
                }
              }
            }}
            placeholder={
              parentId
                ? "Reply in thread…"
                : templates.length > 0
                  ? "Message #channel…  @mention  /template"
                  : "Message #channel…  @mention"
            }
            textareaRef={textareaRef}
            value={body}
          />
        {files.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5 border-t border-border/70 px-3 py-2">
            {files.map((file, index) => (
              <li
                className="inline-flex items-center gap-1 rounded-md bg-hover-fill px-2 py-0.5 text-[11px] text-muted"
                key={`${file.name}-${index}`}
              >
                {file.name}
                <button
                  aria-label={`Remove ${file.name}`}
                  className="rounded p-0.5 hover:text-text-primary"
                  onClick={() =>
                    setFiles((current) => current.filter((_, item) => item !== index))
                  }
                  type="button"
                >
                  <X aria-hidden size={12} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        </div>
      </div>
      <FormError message={fileError ?? state.error} />
    </form>
  );
}
