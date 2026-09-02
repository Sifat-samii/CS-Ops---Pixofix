import { describe, expect, it } from "vitest";

import { parseGmailApiMessage } from "../../lib/gmail/parse-message";
import type { GmailApiMessage } from "../../lib/gmail/parse-message";

function b64url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

describe("parseGmailApiMessage", () => {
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
