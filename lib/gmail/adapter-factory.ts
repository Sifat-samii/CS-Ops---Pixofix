import { FakeGmailAdapter } from "./fake";
import type { GmailAdapter } from "./types";

export function getGmailAdapter(): GmailAdapter {
  return new FakeGmailAdapter();
}
