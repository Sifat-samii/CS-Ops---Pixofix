export const MAILBOX_PURPOSES = ["CLIENT", "PORTAL"] as const;

export type MailboxPurpose = (typeof MAILBOX_PURPOSES)[number];

export const PORTAL_MAILBOX_ADDRESS_LIST = [
  "orderdatadesh@gmail.com",
  "cs.datadesh@gmail.com",
  "orderdata@pixofix.test",
] as const;

const PORTAL_MAILBOX_ADDRESSES = new Set<string>(PORTAL_MAILBOX_ADDRESS_LIST);

export function mailboxPurpose(address: string): MailboxPurpose {
  return PORTAL_MAILBOX_ADDRESSES.has(address.toLowerCase())
    ? "PORTAL"
    : "CLIENT";
}

/**
 * Ticket management runs on the Client mailbox only. Portal mail is paused
 * until its separate order flow exists: no webhook event, no sync, no retry,
 * and no new tickets. The Gmail cursor is left untouched so a later resume
 * catches up from the last successful sync.
 */
export function mailboxIngestEnabled(address: string): boolean {
  return mailboxPurpose(address) === "CLIENT";
}
