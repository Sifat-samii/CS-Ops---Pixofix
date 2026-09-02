import { mailboxPurpose } from "./mailbox-purpose";

export const ASSIGNMENT_QUEUE_MAILBOX_TABS = ["CLIENT", "PORTAL"] as const;

export type AssignmentQueueMailboxTab =
  (typeof ASSIGNMENT_QUEUE_MAILBOX_TABS)[number];

export const DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB: AssignmentQueueMailboxTab =
  "CLIENT";

export function queuedTicketsForMailbox<T extends { mailboxAddress: string }>(
  tickets: readonly T[],
  tab: AssignmentQueueMailboxTab,
): T[] {
  return tickets.filter(
    (ticket) => mailboxPurpose(ticket.mailboxAddress) === tab,
  );
}

export function queueMailboxTabAfterUnassign(
  current: AssignmentQueueMailboxTab,
  mailboxAddress: string | undefined,
): AssignmentQueueMailboxTab {
  if (!mailboxAddress) {
    return current;
  }
  return mailboxPurpose(mailboxAddress);
}

export function queueMailboxEmptyCopy(tab: AssignmentQueueMailboxTab): string {
  return tab === "PORTAL"
    ? "No portal mail waiting."
    : "No client mail waiting.";
}
