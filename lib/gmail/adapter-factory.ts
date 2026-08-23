import {
  gmailCredentialsForAddress,
  hasGmailCredentials,
  type GmailMailboxRef,
} from "./credentials";
import { FakeGmailAdapter } from "./fake";
import { RealGmailAdapter } from "./real";
import type { GmailAdapter } from "./types";

export function getGmailAdapter(
  mailbox: string | GmailMailboxRef,
): GmailAdapter {
  const ref: GmailMailboxRef =
    typeof mailbox === "string" ? { id: mailbox, address: "" } : mailbox;

  if (ref.address && hasGmailCredentials(ref.address)) {
    const credentials = gmailCredentialsForAddress(ref.address);
    if (credentials) {
      return new RealGmailAdapter({ credentials });
    }
  }

  return new FakeGmailAdapter();
}
