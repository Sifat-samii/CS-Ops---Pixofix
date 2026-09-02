export const MAILBOX_PURPOSES = ["CLIENT", "PORTAL"] as const;

export type MailboxPurpose = (typeof MAILBOX_PURPOSES)[number];

const PORTAL_MAILBOX_ADDRESSES = new Set([
  "orderdatadesh@gmail.com",
  "cs.datadesh@gmail.com",
  "orderdata@pixofix.test",
]);

export function mailboxPurpose(address: string): MailboxPurpose {
  return PORTAL_MAILBOX_ADDRESSES.has(address.toLowerCase())
    ? "PORTAL"
    : "CLIENT";
}
