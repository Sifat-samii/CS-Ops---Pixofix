import { FakeGmailAdapter } from "./fake";
import type { GmailAdapter } from "./types";

export function getGmailAdapter(mailboxId: string): GmailAdapter {
  void mailboxId;
  return new FakeGmailAdapter();
}
