"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import {
  applyTextFormat,
  type TextFormatKind,
} from "../../lib/messages/domain/formatting";

const DRAFT_STORAGE_KEY = "tuuo-messages-draft-v1";
const DRAFT_DEBOUNCE_MS = 400;
const HISTORY_LIMIT = 150;

export type TextSnapshot = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

function snapshot(value: string, cursor = value.length): TextSnapshot {
  return { value, selectionStart: cursor, selectionEnd: cursor };
}

function readDraftMap(): Record<string, string> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return {};
    }
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function writeDraftMap(map: Record<string, string>) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors.
  }
}

export function messageDraftKey(conversationId: string, parentId?: string) {
  return `${conversationId}:${parentId ?? "root"}`;
}

export function readMessageDraft(key: string): string {
  return readDraftMap()[key] ?? "";
}

export function writeMessageDraft(key: string, value: string) {
  const map = readDraftMap();
  if (value.length === 0) {
    delete map[key];
  } else {
    map[key] = value;
  }
  writeDraftMap(map);
}

export function clearMessageDraft(key: string) {
  writeMessageDraft(key, "");
}

function isModKey(event: KeyboardEvent) {
  return event.metaKey || event.ctrlKey;
}

export function useRichTextEditor(options?: {
  draftKey?: string;
  initial?: string;
}) {
  const draftKey = options?.draftKey;
  const [value, setValue] = useState(options?.initial ?? "");
  const historyRef = useRef<TextSnapshot[]>([snapshot(options?.initial ?? "")]);
  const indexRef = useRef(0);
  const applyingHistoryRef = useRef(false);
  const draftTimerRef = useRef<number | undefined>(undefined);

  const resetHistory = useCallback((next: string, cursor = next.length) => {
    historyRef.current = [snapshot(next, cursor)];
    indexRef.current = 0;
  }, []);

  useEffect(() => {
    if (!draftKey) {
      return;
    }
    const draft = readMessageDraft(draftKey);
    if (draft.length === 0) {
      return;
    }
    applyingHistoryRef.current = true;
    // Restore persisted draft after hydration so server HTML matches first client render.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
    setValue(draft);
    resetHistory(draft);
  }, [draftKey, resetHistory]);

  const pushHistory = useCallback((entry: TextSnapshot) => {
    const current = historyRef.current[indexRef.current];
    if (current?.value === entry.value) {
      historyRef.current[indexRef.current] = entry;
      return;
    }
    const nextHistory = historyRef.current.slice(0, indexRef.current + 1);
    nextHistory.push(entry);
    while (nextHistory.length > HISTORY_LIMIT) {
      nextHistory.shift();
    }
    historyRef.current = nextHistory;
    indexRef.current = nextHistory.length - 1;
  }, []);

  const update = useCallback(
    (next: string, selectionStart: number, selectionEnd = selectionStart) => {
      setValue(next);
      if (applyingHistoryRef.current) {
        applyingHistoryRef.current = false;
        return { selectionStart, selectionEnd };
      }
      pushHistory({ value: next, selectionStart, selectionEnd });
      return { selectionStart, selectionEnd };
    },
    [pushHistory],
  );

  const undo = useCallback((): TextSnapshot | null => {
    if (indexRef.current <= 0) {
      return null;
    }
    indexRef.current -= 1;
    const entry = historyRef.current[indexRef.current];
    if (!entry) {
      return null;
    }
    applyingHistoryRef.current = true;
    setValue(entry.value);
    return entry;
  }, []);

  const redo = useCallback((): TextSnapshot | null => {
    if (indexRef.current >= historyRef.current.length - 1) {
      return null;
    }
    indexRef.current += 1;
    const entry = historyRef.current[indexRef.current];
    if (!entry) {
      return null;
    }
    applyingHistoryRef.current = true;
    setValue(entry.value);
    return entry;
  }, []);

  const reset = useCallback(
    (next = "") => {
      setValue(next);
      resetHistory(next);
      if (draftKey) {
        clearMessageDraft(draftKey);
      }
    },
    [draftKey, resetHistory],
  );

  useEffect(() => {
    if (!draftKey) {
      return;
    }
    window.clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(() => {
      writeMessageDraft(draftKey, value);
    }, DRAFT_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(draftTimerRef.current);
    };
  }, [draftKey, value]);

  useEffect(() => {
    if (!draftKey) {
      return;
    }
    return () => {
      writeMessageDraft(draftKey, value);
    };
  }, [draftKey, value]);

  const handleShortcutKeyDown = useCallback(
    (
      event: KeyboardEvent<HTMLTextAreaElement>,
      handlers?: {
        onFormat?: (kind: TextFormatKind) => void;
        beforeDefault?: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
      },
    ): TextSnapshot | "handled" | null => {
      if (handlers?.beforeDefault?.(event)) {
        return "handled";
      }

      if (isModKey(event)) {
        const key = event.key.toLowerCase();
        if (key === "z" && !event.shiftKey) {
          event.preventDefault();
          return undo();
        }
        if (key === "y" || (key === "z" && event.shiftKey)) {
          event.preventDefault();
          return redo();
        }
        if (handlers?.onFormat) {
          if (key === "b") {
            event.preventDefault();
            handlers.onFormat("bold");
            return "handled";
          }
          if (key === "i") {
            event.preventDefault();
            handlers.onFormat("italic");
            return "handled";
          }
          if (key === "u") {
            event.preventDefault();
            handlers.onFormat("underline");
            return "handled";
          }
          if (key === "k") {
            event.preventDefault();
            handlers.onFormat("link");
            return "handled";
          }
        }
      }

      return null;
    },
    [redo, undo],
  );

  const applyFormat = useCallback(
    (
      kind: TextFormatKind,
      textarea: HTMLTextAreaElement,
      link?: { url: string; label: string },
    ) => {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const next = applyTextFormat(kind, value, start, end, link);
      update(next.value, next.selectionStart, next.selectionEnd);
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
      });
    },
    [update, value],
  );

  return {
    applyFormat,
    handleShortcutKeyDown,
    redo,
    reset,
    undo,
    update,
    value,
  };
}

export const MESSAGE_EDITOR_HINT =
  "Formatting shortcuts: Ctrl+B bold, Ctrl+I italic, Ctrl+U underline, Ctrl+K link, Ctrl+Z undo, Ctrl+Y redo. Shift+Enter adds a new line. Ctrl+Enter sends.";
