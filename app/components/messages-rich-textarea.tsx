"use client";

import {
  Bold,
  Italic,
  Link,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  TextQuote,
  Type,
  Underline,
  Undo2,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import {
  applyTextFormat,
  type TextFormatKind,
} from "../../lib/messages/domain/formatting";
import {
  MESSAGE_EDITOR_HINT,
  type TextSnapshot,
  useRichTextEditor,
} from "./messages-text-editor-state";

function ToolbarButton({
  active,
  ariaLabel,
  ariaKeyShortcuts,
  disabled,
  onClick,
  children,
}: {
  active?: boolean;
  ariaLabel: string;
  ariaKeyShortcuts?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      aria-keyshortcuts={ariaKeyShortcuts}
      aria-label={ariaLabel}
      className={`rounded p-1.5 transition-colors disabled:opacity-45 ${
        active
          ? "bg-hover-fill text-text-primary"
          : "text-muted hover:bg-hover-fill hover:text-text-primary"
      }`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden className="mx-0.5 h-5 w-px bg-border/80" />;
}

export function MessagesFormatToolbar({
  disabled,
  onFormat,
  onRedo,
  onUndo,
}: {
  disabled?: boolean;
  onFormat: (kind: TextFormatKind) => void;
  onRedo?: () => void;
  onUndo?: () => void;
}) {
  return (
    <div
      aria-label="Text formatting"
      className="flex flex-wrap items-center gap-0.5 border-b border-border/70 px-2 py-1"
      role="toolbar"
    >
      <ToolbarButton
        ariaKeyShortcuts="Control+Z"
        ariaLabel="Undo"
        disabled={disabled}
        onClick={() => onUndo?.()}
      >
        <Undo2 aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton
        ariaKeyShortcuts="Control+Y"
        ariaLabel="Redo"
        disabled={disabled}
        onClick={() => onRedo?.()}
      >
        <Redo2 aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        ariaKeyShortcuts="Control+B"
        ariaLabel="Bold"
        disabled={disabled}
        onClick={() => onFormat("bold")}
      >
        <Bold aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton
        ariaKeyShortcuts="Control+I"
        ariaLabel="Italic"
        disabled={disabled}
        onClick={() => onFormat("italic")}
      >
        <Italic aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton
        ariaKeyShortcuts="Control+U"
        ariaLabel="Underline"
        disabled={disabled}
        onClick={() => onFormat("underline")}
      >
        <Underline aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton ariaLabel="Strikethrough" disabled={disabled} onClick={() => onFormat("strike")}>
        <Strikethrough aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        ariaKeyShortcuts="Control+K"
        ariaLabel="Insert link"
        disabled={disabled}
        onClick={() => onFormat("link")}
      >
        <Link aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        ariaLabel="Numbered list"
        disabled={disabled}
        onClick={() => onFormat("orderedList")}
      >
        <ListOrdered aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton
        ariaLabel="Bulleted list"
        disabled={disabled}
        onClick={() => onFormat("bulletList")}
      >
        <List aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
      <ToolbarButton
        ariaLabel="Block quote"
        disabled={disabled}
        onClick={() => onFormat("blockquote")}
      >
        <TextQuote aria-hidden size={16} strokeWidth={2} />
      </ToolbarButton>
    </div>
  );
}

export function restoreTextareaSelection(
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  entry: TextSnapshot | null | "handled",
) {
  if (!entry || entry === "handled") {
    return;
  }
  requestAnimationFrame(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.focus();
    textarea.setSelectionRange(entry.selectionStart, entry.selectionEnd);
  });
}

export function runTextareaFormat(
  kind: TextFormatKind,
  value: string,
  onChange: (value: string, cursor: number, selectionEnd?: number) => void,
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  disabled?: boolean,
) {
  const textarea = textareaRef.current;
  if (!textarea || disabled) {
    return;
  }
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  let link: { url: string; label: string } | undefined;
  if (kind === "link") {
    const selected = value.slice(start, end);
    const url = window.prompt("Link URL");
    if (!url) {
      return;
    }
    const label =
      selected.length > 0 ? selected : (window.prompt("Link text", url) ?? url);
    link = { url, label };
  }
  const next = applyTextFormat(kind, value, start, end, link);
  onChange(next.value, next.selectionStart, next.selectionEnd);
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
  });
}

function RichTextareaShell({
  disabled,
  footerEnd,
  footerStart,
  hintId,
  id,
  maxLength,
  minRows,
  name,
  onChange,
  onFormat,
  onKeyDown,
  onRedo,
  onUndo,
  placeholder,
  textareaClassName,
  textareaRef,
  toolbarOpen,
  value,
  onToggleToolbar,
}: {
  disabled?: boolean;
  footerEnd?: ReactNode;
  footerStart?: ReactNode;
  hintId: string;
  id: string;
  maxLength?: number;
  minRows?: number;
  name?: string;
  onChange: (value: string, cursor: number, selectionEnd?: number) => void;
  onFormat: (kind: TextFormatKind) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onRedo?: () => void;
  onUndo?: () => void;
  placeholder?: string;
  textareaClassName?: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  toolbarOpen: boolean;
  value: string;
  onToggleToolbar: () => void;
}) {
  return (
    <div className="min-w-0 flex-1">
      {toolbarOpen ? (
        <MessagesFormatToolbar
          disabled={disabled}
          onFormat={onFormat}
          onRedo={onRedo}
          onUndo={onUndo}
        />
      ) : null}
      <label className="sr-only" htmlFor={id}>
        Message text
      </label>
      <textarea
        aria-describedby={hintId}
        aria-keyshortcuts="Control+Z Control+Y Control+B Control+I Control+U Control+K"
        autoComplete="off"
        className={
          textareaClassName ??
          "block max-h-48 min-h-[2.75rem] w-full resize-none border-0 bg-transparent px-3 py-2 text-[15px] leading-snug text-text-primary placeholder:text-muted/80 focus:outline-none disabled:opacity-55"
        }
        disabled={disabled}
        id={id}
        maxLength={maxLength}
        name={name}
        onChange={(event) =>
          onChange(event.target.value, event.target.selectionStart, event.target.selectionEnd)
        }
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        ref={textareaRef}
        rows={minRows}
        spellCheck
        value={value}
      />
      <p className="sr-only" id={hintId}>
        {MESSAGE_EDITOR_HINT}
      </p>
      <div className="flex items-center justify-between gap-2 border-t border-border/60 px-1.5 py-1">
        <div className="flex items-center gap-0.5">
          {footerStart}
          <ToolbarButton
            active={toolbarOpen}
            ariaLabel={toolbarOpen ? "Hide formatting toolbar" : "Show formatting toolbar"}
            disabled={disabled}
            onClick={onToggleToolbar}
          >
            <Type aria-hidden size={16} strokeWidth={2} />
          </ToolbarButton>
        </div>
        {footerEnd}
      </div>
    </div>
  );
}

export function MessagesRichTextarea({
  disabled,
  footerEnd,
  footerStart,
  id,
  maxLength,
  minRows = 2,
  name,
  onChange,
  onFormat,
  onKeyDown,
  onRedo,
  onUndo,
  placeholder,
  textareaRef: externalRef,
  value,
}: {
  disabled?: boolean;
  footerEnd?: ReactNode;
  footerStart?: ReactNode;
  id: string;
  maxLength?: number;
  minRows?: number;
  name?: string;
  onChange: (value: string, cursor: number, selectionEnd?: number) => void;
  onFormat: (kind: TextFormatKind) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onRedo?: () => void;
  onUndo?: () => void;
  placeholder?: string;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  value: string;
}) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef ?? internalRef;
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const hintId = `${id}-hint`;

  return (
    <RichTextareaShell
      disabled={disabled}
      footerEnd={footerEnd}
      footerStart={footerStart}
      hintId={hintId}
      id={id}
      maxLength={maxLength}
      minRows={minRows}
      name={name}
      onChange={onChange}
      onFormat={onFormat}
      onKeyDown={onKeyDown}
      onRedo={onRedo}
      onUndo={onUndo}
      placeholder={placeholder}
      textareaRef={textareaRef}
      toolbarOpen={toolbarOpen}
      value={value}
      onToggleToolbar={() => setToolbarOpen((open) => !open)}
    />
  );
}

export function MessagesRichField({
  disabled,
  draftKey,
  id,
  initialValue = "",
  maxLength,
  minRows = 4,
  name,
  onValueChange,
  placeholder,
}: {
  disabled?: boolean;
  draftKey?: string;
  id: string;
  initialValue?: string;
  maxLength?: number;
  minRows?: number;
  name?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
}) {
  const editor = useRichTextEditor({ draftKey, initial: initialValue });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const hintId = `${id}-hint`;

  useEffect(() => {
    onValueChange?.(editor.value);
    // Restore parent state when a saved draft loads on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function syncChange(next: string, cursor: number, selectionEnd?: number) {
    editor.update(next, cursor, selectionEnd);
    onValueChange?.(next);
  }

  function format(kind: TextFormatKind) {
    runTextareaFormat(kind, editor.value, syncChange, textareaRef, disabled);
  }

  function handleUndo() {
    const entry = editor.undo();
    restoreTextareaSelection(textareaRef, entry);
    if (entry) {
      onValueChange?.(entry.value);
    }
  }

  function handleRedo() {
    const entry = editor.redo();
    restoreTextareaSelection(textareaRef, entry);
    if (entry) {
      onValueChange?.(entry.value);
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-elevated/40">
      <RichTextareaShell
        disabled={disabled}
        hintId={hintId}
        id={id}
        maxLength={maxLength}
        minRows={minRows}
        name={name}
        onChange={syncChange}
        onFormat={format}
        onKeyDown={(event) => {
          const result = editor.handleShortcutKeyDown(event, { onFormat: format });
          restoreTextareaSelection(textareaRef, result);
          if (result && result !== "handled") {
            onValueChange?.(result.value);
          }
        }}
        onRedo={handleRedo}
        onUndo={handleUndo}
        placeholder={placeholder}
        textareaClassName="ui-field min-h-[6rem] w-full resize-y rounded-none border-0 bg-transparent px-3 py-2 text-sm focus:ring-0"
        textareaRef={textareaRef}
        toolbarOpen={toolbarOpen}
        value={editor.value}
        onToggleToolbar={() => setToolbarOpen((open) => !open)}
      />
    </div>
  );
}
