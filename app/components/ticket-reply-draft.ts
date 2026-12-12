"use client";

const KEY_PREFIX = "tuuo-ticket-reply-draft-v1:";

function storageKey(ticketId: string) {
  return `${KEY_PREFIX}${ticketId}`;
}

export function readTicketReplyDraft(ticketId: string): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.localStorage.getItem(storageKey(ticketId)) ?? "";
  } catch {
    return "";
  }
}

export function writeTicketReplyDraft(ticketId: string, value: string) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (value.trim()) {
      window.localStorage.setItem(storageKey(ticketId), value);
    } else {
      window.localStorage.removeItem(storageKey(ticketId));
    }
  } catch {
    // Private mode or quota: the draft simply is not persisted.
  }
}
