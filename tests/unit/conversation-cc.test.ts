import { describe, expect, it } from "vitest";

import {
  MAX_CONVERSATION_CC,
  normalizeConversationCc,
  replyAllCc,
} from "../../lib/tickets/domain/conversation-cc";

describe("replyAllCc", () => {
  it("Reply Alls extras from To and Cc except the customer and our mailbox", () => {
    expect(
      replyAllCc({
        mailboxAddress: "support@pixofix.com",
        customerEmail: "Travis.Dorn@barcouniforms.com",
        toAddresses: [
          "support@pixofix.com",
          "production@pixofix.com",
          "Travis.Dorn@barcouniforms.com",
        ],
        ccAddresses: ["studio@client.com", "SUPPORT@pixofix.com"],
      }),
    ).toEqual(["production@pixofix.com", "studio@client.com"]);
  });

  it("returns an empty list when only the customer and mailbox are present", () => {
    expect(
      replyAllCc({
        mailboxAddress: "support@pixofix.test",
        customerEmail: "ada@client.com",
        toAddresses: ["support@pixofix.test"],
        ccAddresses: [],
      }),
    ).toEqual([]);
  });
});

describe("normalizeConversationCc", () => {
  it("rejects the mailbox, the To address, duplicates, empties, and overflow", () => {
    expect(() =>
      normalizeConversationCc({
        addresses: ["not-an-email", "ada@client.com"],
        mailboxAddress: "support@pixofix.com",
        customerEmail: "ada@client.com",
      }),
    ).toThrow(/valid email/i);

    expect(() =>
      normalizeConversationCc({
        addresses: ["support@pixofix.com"],
        mailboxAddress: "support@pixofix.com",
        customerEmail: "ada@client.com",
      }),
    ).toThrow(/mailbox/i);

    const many = Array.from(
      { length: MAX_CONVERSATION_CC + 1 },
      (_, index) => `cc${index}@client.com`,
    );
    expect(() =>
      normalizeConversationCc({
        addresses: many,
        mailboxAddress: "support@pixofix.com",
        customerEmail: "ada@client.com",
      }),
    ).toThrow(/20/i);
  });

  it("keeps unique extra addresses, case-insensitive", () => {
    expect(
      normalizeConversationCc({
        addresses: [
          " Production@pixofix.com ",
          "production@pixofix.com",
          "studio@client.com",
        ],
        mailboxAddress: "support@pixofix.com",
        customerEmail: "ada@client.com",
      }),
    ).toEqual(["Production@pixofix.com", "studio@client.com"]);
  });
});
