import {
  gmailCredentialsForAddress,
  hasGmailCredentials,
  type GmailMailboxRef,
} from "./credentials";
import { FakeGmailAdapter } from "./fake";
import { RealGmailAdapter } from "./real";
import type { GmailAdapter } from "./types";

export function getGmailAdapter(
  mailbox: GmailMailboxRef,
): GmailAdapter {
  if (hasGmailCredentials(mailbox.address)) {
    const credentials = gmailCredentialsForAddress(mailbox.address);
    if (credentials) {
      return new RealGmailAdapter({ credentials });
    }
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      `Gmail OAuth credentials are not configured for mailbox ${mailbox.address}`,
    );
  }

  return new FakeGmailAdapter();
}
