import { afterEach, describe, expect, it } from "vitest";

import { getGmailAdapter } from "../../lib/gmail/adapter-factory";
import { FakeGmailAdapter } from "../../lib/gmail/fake";
import { RealGmailAdapter } from "../../lib/gmail/real";

describe("getGmailAdapter", () => {
  afterEach(() => {
    delete process.env.GMAIL_OAUTH_CLIENT_ID;
    delete process.env.GMAIL_OAUTH_CLIENT_SECRET;
    delete process.env.GMAIL_PUBSUB_TOPIC;
    delete process.env.GMAIL_CLIENT_MAIL_REFRESH_TOKEN;
    delete process.env.GMAIL_PORTAL_MAIL_REFRESH_TOKEN;
    delete process.env.GMAIL_CLIENT_MAIL_ADDRESS;
  });

  it("returns FakeGmailAdapter when tokens are missing", () => {
    const adapter = getGmailAdapter({
      id: "mb-1",
      address: "support@pixofix.test",
    });
    expect(adapter).toBeInstanceOf(FakeGmailAdapter);
  });

  it("returns RealGmailAdapter when the mailbox has a refresh token", () => {
    process.env.GMAIL_OAUTH_CLIENT_ID = "id";
    process.env.GMAIL_OAUTH_CLIENT_SECRET = "secret";
    process.env.GMAIL_PUBSUB_TOPIC = "projects/p/topics/gmail-push";
    process.env.GMAIL_CLIENT_MAIL_ADDRESS = "support@pixofix.test";
    process.env.GMAIL_CLIENT_MAIL_REFRESH_TOKEN = "refresh";
    const adapter = getGmailAdapter({
      id: "mb-1",
      address: "support@pixofix.test",
    });
    expect(adapter).toBeInstanceOf(RealGmailAdapter);
  });
});
