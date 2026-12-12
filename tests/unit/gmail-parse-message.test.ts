import { describe, expect, it } from "vitest";

import { parseGmailApiMessage, parseGmailApiMessageManifest } from "../../lib/gmail/parse-message";
import type { GmailApiMessage } from "../../lib/gmail/parse-message";
import { FakeGmailAdapter } from "../../lib/gmail/fake";

function b64url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

describe("parseGmailApiMessage", () => {
  it("preserves MIME part identity, normalizes CID and disposition, and names inline images", () => {
    const parsed = parseGmailApiMessage({ payload: { parts: [
      { partId: "1.2", filename: "proof.png", mimeType: "image/png",
        headers: [{ name: "Content-ID", value: " < proof @client > " },
          { name: "Content-Disposition", value: ' INLINE; filename="proof.png"' }],
        body: { data: b64url("image") } },
      { mimeType: "image/jpeg", headers: [{ name: "Content-ID", value: "<body@client>" }],
        body: { data: b64url("image") } },
    ] } });
    expect(parsed.attachments).toMatchObject([
      { filename: "proof.png", gmailPartId: "1.2", contentId: "proof@client", contentDisposition: "inline" },
      { filename: "part-0.1.jpg", gmailPartId: "0.1", contentId: "body@client" },
    ]);
  });

  it("returns attachment manifests without decoding or exposing attachment data", () => {
    const manifest = parseGmailApiMessageManifest({ id: "manifest", payload: { parts: [
      { mimeType: "text/plain", body: { data: b64url("Keep the body.") } },
      { partId: "2", filename: "proof.pdf", mimeType: "application/pdf",
        body: { attachmentId: "large-file", size: 123 } },
      { filename: "small.png", mimeType: "image/png", body: { data: b64url("embedded"), size: 8 } },
    ] } });
    expect(manifest.textBody).toBe("Keep the body.");
    expect(manifest.attachments).toMatchObject([
      { filename: "proof.pdf", gmailPartId: "2", sizeBytes: 123 },
      { filename: "small.png", gmailPartId: "0.2", sizeBytes: 8 },
    ]);
    expect(manifest.attachments.every((part) => !("data" in part))).toBe(true);
  });

  it("keeps full fake-message bytes intact when returning a metadata-only manifest", async () => {
    const adapter = new FakeGmailAdapter();
    adapter.seed({ id: "fake", threadId: "thread", subject: "Proof", from: { email: "ada@example.com" },
      to: [], cc: [], textBody: "See proof", sentAt: new Date(), attachments: [{ filename: "proof.png",
        mimeType: "image/png", sizeBytes: 5, data: Buffer.from("image"), gmailPartId: "1", contentId: "proof" }] });
    const manifest = await adapter.getMessageManifest("fake");
    expect(manifest.attachments).toEqual([{ filename: "proof.png", mimeType: "image/png", sizeBytes: 5,
      gmailPartId: "1", contentId: "proof" }]);
    expect((await adapter.getMessage("fake")).attachments[0]?.data).toEqual(Buffer.from("image"));
    expect(adapter.sent).toHaveLength(0);
  });
  it("parses a plain-text message and From display name", () => {
    const message: GmailApiMessage = {
      id: "m-1",
      threadId: "th-1",
      internalDate: "1700000000000",
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "Subject", value: "VPN access" },
          { name: "From", value: "Ada Lovelace <ada@client.com>" },
          { name: "To", value: "support@pixofix.com" },
          { name: "In-Reply-To", value: "<prev@mail>" },
          { name: "References", value: "<root@mail> <prev@mail>" },
        ],
        body: { data: b64url("I cannot connect.") },
      },
    };

    expect(parseGmailApiMessage(message)).toEqual({
      id: "m-1",
      threadId: "th-1",
      subject: "VPN access",
      from: { name: "Ada Lovelace", email: "ada@client.com" },
      to: ["support@pixofix.com"],
      cc: [],
      textBody: "I cannot connect.",
      htmlBody: undefined,
      inReplyTo: "<prev@mail>",
      references: "<root@mail> <prev@mail>",
      sentAt: new Date(1_700_000_000_000),
      attachments: [],
    });
  });

  it("walks multipart parts and inline attachments with filenames", () => {
    const message: GmailApiMessage = {
      id: "m-2",
      threadId: "th-2",
      internalDate: "1700000001000",
      payload: {
        mimeType: "multipart/mixed",
        headers: [
          { name: "subject", value: "Files" },
          { name: "from", value: "ada@client.com" },
          { name: "to", value: "support@pixofix.com, cc@studio.com" },
        ],
        parts: [
          {
            mimeType: "multipart/alternative",
            parts: [
              {
                mimeType: "text/plain",
                body: { data: b64url("See attached.") },
              },
              {
                mimeType: "text/html",
                body: { data: b64url("<p>See attached.</p>") },
              },
            ],
          },
          {
            filename: "brief.pdf",
            mimeType: "application/pdf",
            body: { data: b64url("pdf-bytes"), size: 9 },
          },
        ],
      },
    };

    const parsed = parseGmailApiMessage(message);
    expect(parsed.textBody).toBe("See attached.");
    expect(parsed.htmlBody).toBe("<p>See attached.</p>");
    expect(parsed.from).toEqual({ email: "ada@client.com" });
    expect(parsed.to).toEqual(["support@pixofix.com", "cc@studio.com"]);
    expect(parsed.cc).toEqual([]);
    expect(parsed.attachments).toEqual([
      {
        filename: "brief.pdf",
        mimeType: "application/pdf",
        sizeBytes: 9,
        gmailPartId: "0.1",
        contentId: undefined,
        contentDisposition: undefined,
        data: Buffer.from("pdf-bytes"),
      },
    ]);
  });

  it("parses the Cc header separately from To", () => {
    const message: GmailApiMessage = {
      id: "m-3",
      threadId: "th-3",
      internalDate: "1700000002000",
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "Subject", value: "Recolor" },
          { name: "From", value: "Travis.Dorn@barcouniforms.com" },
          { name: "To", value: "support@pixofix.com, production@pixofix.com" },
          { name: "Cc", value: "studio@client.com, art@client.com" },
        ],
        body: { data: b64url("Please recolor.") },
      },
    };
    const parsed = parseGmailApiMessage(message);
    expect(parsed.to).toEqual(["support@pixofix.com", "production@pixofix.com"]);
    expect(parsed.cc).toEqual(["studio@client.com", "art@client.com"]);
  });
});
