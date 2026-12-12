import { afterEach, describe, expect, it, vi } from "vitest";

import type { GmailApiMessage } from "../../lib/gmail/parse-message";
import type { GmailApi } from "../../lib/gmail/real";
import { RealGmailAdapter } from "../../lib/gmail/real";

const credentials = {
  clientId: "client-id",
  clientSecret: "client-secret",
  refreshToken: "refresh-token",
  topicName: "projects/p/topics/gmail-push",
};

function b64url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function message(id: string, threadId: string): GmailApiMessage {
  return {
    id,
    threadId,
    internalDate: "1700000000000",
    payload: {
      mimeType: "text/plain",
      headers: [
        { name: "Subject", value: "Hello" },
        { name: "From", value: "ada@client.com" },
        { name: "To", value: "support@pixofix.com" },
      ],
      body: { data: b64url("Hi") },
    },
  };
}

function createApi(overrides: Partial<GmailApi> = {}): GmailApi & {
  sent: Array<{ raw: string; threadId: string }>;
  watchedTopic?: string;
} {
  const sent: Array<{ raw: string; threadId: string }> = [];
  const api: GmailApi & {
    sent: Array<{ raw: string; threadId: string }>;
    watchedTopic?: string;
  } = {
    sent,
    async listHistory() {
      return { history: [], historyId: "1" };
    },
    async listMessages() {
      return { messages: [] };
    },
    async getMessage(messageId) {
      return message(messageId, "th-1");
    },
    async getAttachment() {
      return b64url("file");
    },
    async sendRaw(raw, threadId) {
      sent.push({ raw, threadId });
      return { id: "out-1", threadId };
    },
    async watch(topicName) {
      api.watchedTopic = topicName;
      return { historyId: "50", expiration: "1780000000000" };
    },
    ...overrides,
  };
  return api;
}

describe("RealGmailAdapter", () => {
  it("reads a message manifest without fetching attachment bytes or sending mail", async () => {
    const getAttachment = vi.fn(async () => b64url("must not load"));
    const sendRaw = vi.fn(async () => ({ id: "must-not-send", threadId: "thread" }));
    const api = createApi({ getAttachment, sendRaw, async getMessage() {
      return { id: "m-manifest", payload: { parts: [
        { mimeType: "text/html", body: { data: b64url('<p>Proof</p><img src="cid:proof">') } },
        { filename: "proof.png", partId: "1", mimeType: "image/png",
          headers: [{ name: "Content-ID", value: "<proof>" }],
          body: { attachmentId: "att-1", size: 12 } },
      ] } };
    } });
    const manifest = await new RealGmailAdapter({ credentials, api }).getMessageManifest("m-manifest");
    expect(manifest.htmlBody).toContain("cid:proof");
    expect(manifest.attachments).toEqual([{ filename: "proof.png", mimeType: "image/png",
      sizeBytes: 12, gmailPartId: "1", contentId: "proof", contentDisposition: undefined }]);
    expect(getAttachment).not.toHaveBeenCalled();
    expect(sendRaw).not.toHaveBeenCalled();
  });

  it("hydrates filename-less inline image parts while preserving their CID", async () => {
    const api = createApi({ async getMessage() {
      return { id: "m-inline", payload: { parts: [{ mimeType: "image/png",
        headers: [{ name: "Content-ID", value: "<proof>" }, { name: "Content-Disposition", value: "inline" }],
        body: { attachmentId: "image-id", size: 5 } }] } };
    }, async getAttachment(messageId, attachmentId) {
      expect(messageId).toBe("m-inline");
      expect(attachmentId).toBe("image-id");
      return b64url("image");
    } });
    const parsed = await new RealGmailAdapter({ credentials, api }).getMessage("m-inline");
    expect(parsed.attachments).toEqual([{ filename: "part-0.0.png", gmailPartId: "0.0", mimeType: "image/png",
      sizeBytes: 5, contentId: "proof", contentDisposition: "inline", data: Buffer.from("image") }]);
  });
  it("lists messageAdded history across pages", async () => {
    const api = createApi({
      async listHistory({ pageToken }) {
        if (!pageToken) {
          return {
            history: [
              {
                messagesAdded: [
                  { message: { id: "m-1", threadId: "th-1" } },
                ],
              },
            ],
            historyId: "10",
            nextPageToken: "p2",
          };
        }
        return {
          history: [
            {
              messagesAdded: [
                { message: { id: "m-2", threadId: "th-2" } },
              ],
            },
          ],
          historyId: "12",
        };
      },
    });
    const adapter = new RealGmailAdapter({ credentials, api });
    await expect(adapter.listHistory("1")).resolves.toEqual({
      records: [
        { messageId: "m-1", threadId: "th-1" },
        { messageId: "m-2", threadId: "th-2" },
      ],
      latestHistoryId: "12",
      requiresFullSync: false,
    });
  });

  it("lists all messages since a recovery timestamp across pages", async () => {
    const calls: Array<{ query: string; pageToken?: string }> = [];
    const api = createApi({
      async listMessages(input) {
        calls.push(input);
        if (!input.pageToken) {
          return {
            messages: [{ id: "m-1", threadId: "th-1" }],
            nextPageToken: "p2",
          };
        }
        return { messages: [{ id: "m-2", threadId: "th-2" }] };
      },
    });
    const adapter = new RealGmailAdapter({ credentials, api });

    await expect(
      adapter.listMessagesSince(new Date("2026-08-24T10:00:00.000Z")),
    ).resolves.toEqual([
      { messageId: "m-1", threadId: "th-1" },
      { messageId: "m-2", threadId: "th-2" },
    ]);
    expect(calls).toEqual([
      { query: "after:1787565600 in:anywhere", pageToken: undefined },
      { query: "after:1787565600 in:anywhere", pageToken: "p2" },
    ]);
  });

  it("maps invalid history 404 to requiresFullSync", async () => {
    const api = createApi({
      async listHistory() {
        throw { code: 404 };
      },
    });
    const adapter = new RealGmailAdapter({ credentials, api });
    await expect(adapter.listHistory("stale")).resolves.toEqual({
      records: [],
      latestHistoryId: "stale",
      requiresFullSync: true,
    });
  });

  it("maps expired-history HTTP 400 to requiresFullSync", async () => {
    const api = createApi({
      async listHistory() {
        throw { code: 400, message: "Start history id is too old" };
      },
    });
    const adapter = new RealGmailAdapter({ credentials, api });
    await expect(adapter.listHistory("stale")).resolves.toEqual({
      records: [],
      latestHistoryId: "stale",
      requiresFullSync: true,
    });
  });

  it("parses getMessage and fetches named attachmentIds", async () => {
    const api = createApi({
      async getMessage() {
        return {
          id: "m-att",
          threadId: "th-att",
          internalDate: "1700000000000",
          payload: {
            mimeType: "multipart/mixed",
            headers: [
              { name: "Subject", value: "Files" },
              { name: "From", value: "ada@client.com" },
              { name: "To", value: "support@pixofix.com" },
            ],
            parts: [
              {
                mimeType: "text/plain",
                body: { data: b64url("See file.") },
              },
              {
                filename: "brief.pdf",
                mimeType: "application/pdf",
                body: { attachmentId: "att-1", size: 4 },
              },
            ],
          },
        };
      },
      async getAttachment(messageId, attachmentId) {
        expect(messageId).toBe("m-att");
        expect(attachmentId).toBe("att-1");
        return b64url("pdf!");
      },
    });
    const adapter = new RealGmailAdapter({ credentials, api });
    const parsed = await adapter.getMessage("m-att");
    expect(parsed.textBody).toBe("See file.");
    expect(parsed.attachments).toEqual([
      {
        filename: "brief.pdf",
        mimeType: "application/pdf",
        sizeBytes: 4,
        gmailPartId: "0.1",
        contentId: undefined,
        contentDisposition: undefined,
        data: Buffer.from("pdf!"),
      },
    ]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses to send anything while outbound email is off", async () => {
    vi.stubEnv("OUTBOUND_EMAIL_ENABLED", "");
    const api = createApi();
    const adapter = new RealGmailAdapter({ credentials, api });
    await expect(
      adapter.sendReply({
        threadId: "th-1",
        subject: "Re: Hello",
        to: ["ada@client.com"],
        textBody: "Should never leave.",
      }),
    ).rejects.toThrow(/Outbound email is off/);
    expect(api.sent).toHaveLength(0);
  });

  it("sends a reply on the same thread and renews watch on the configured topic", async () => {
    vi.stubEnv("OUTBOUND_EMAIL_ENABLED", "true");
    const api = createApi();
    const adapter = new RealGmailAdapter({ credentials, api });
    await expect(
      adapter.sendReply({
        threadId: "th-1",
        subject: "Re: Hello",
        to: ["ada@client.com"],
        cc: ["studio@client.com"],
        textBody: "Working on it.",
        inReplyTo: "m-1",
        references: "m-1",
      }),
    ).resolves.toEqual({ messageId: "out-1", threadId: "th-1" });
    expect(api.sent[0]?.threadId).toBe("th-1");
    const raw = Buffer.from(api.sent[0]?.raw ?? "", "base64url").toString();
    expect(raw).toContain("Working on it.");
    expect(raw).toContain("Cc: studio@client.com");

    await expect(
      adapter.sendReply({
        threadId: "th-1",
        subject: "Re: Hello",
        to: ["ada@client.com"],
        textBody: "*Done.*",
        htmlBody: "<p><strong>Done.</strong></p>",
        attachments: [
          {
            filename: "proof.pdf",
            mimeType: "application/pdf",
            data: Buffer.from("%PDF-1.4"),
          },
        ],
      }),
    ).resolves.toEqual({ messageId: "out-1", threadId: "th-1" });
    const mixed = Buffer.from(api.sent[1]?.raw ?? "", "base64url").toString();
    expect(mixed).toContain("multipart/mixed");
    expect(mixed).toContain("<p><strong>Done.</strong></p>");
    expect(mixed).toContain('filename="proof.pdf"');

    await expect(adapter.renewWatch()).resolves.toEqual({
      historyId: "50",
      expiration: new Date(1_780_000_000_000),
    });
    expect(api.watchedTopic).toBe("projects/p/topics/gmail-push");
  });
});
