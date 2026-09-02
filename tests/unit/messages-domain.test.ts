import { describe, expect, it } from "vitest";
import {
  applyInlineFormat,
  applyLinePrefix,
  applyLinkFormat,
  buildMentionOptions,
  detectActiveMention,
  isConversationUnread,
  isSafeMessageLink,
  matchChannelTemplates,
  messageBodyToHtml,
  normalizeChannelName,
  normalizeTemplateTitle,
  parseMentions,
  replaceActiveMention,
  sortPair,
  splitMessageBodyBlocks,
} from "../../lib/messages/domain";
import {
  isImageAttachmentMimeType,
  normalizeAttachmentMimeType,
  validateMessageAttachmentMeta,
} from "../../lib/messages/domain/attachments";
import { messageDraftKey } from "../../app/components/messages-text-editor-state";

describe("attachment mime types", () => {
  it("infers image types from file names when the browser omits mime", () => {
    expect(normalizeAttachmentMimeType("screenshot.png", "")).toBe("image/png");
    expect(normalizeAttachmentMimeType("photo.jpg", "")).toBe("image/jpeg");
    expect(isImageAttachmentMimeType("", "diagram.png")).toBe(true);
  });

  it("normalizes common image mime aliases", () => {
    expect(normalizeAttachmentMimeType("photo.jpg", "image/jpg")).toBe("image/jpeg");
    expect(isImageAttachmentMimeType("image/x-png", "diagram.png")).toBe(true);
    expect(isImageAttachmentMimeType("image/gif", "animation.gif")).toBe(true);
    expect(isImageAttachmentMimeType("image/svg+xml", "logo.svg")).toBe(false);
  });

  it("uses the ticket MIME allowlist and size policy for messages", () => {
    expect(() =>
      validateMessageAttachmentMeta({
        mimeType: "application/pdf",
        sizeBytes: 1024,
      }),
    ).not.toThrow();
    expect(() =>
      validateMessageAttachmentMeta({
        mimeType: "application/pdf",
        sizeBytes: 0,
      }),
    ).toThrow(/size/);
    expect(() =>
      validateMessageAttachmentMeta({
        mimeType: "text/html",
        sizeBytes: 1024,
      }),
    ).toThrow(/type/);
  });

  it("falls back to octet-stream for unknown extensions", () => {
    expect(normalizeAttachmentMimeType("archive.rar", "")).toBe(
      "application/octet-stream",
    );
    expect(isImageAttachmentMimeType("application/octet-stream", "archive.rar")).toBe(
      false,
    );
  });
});

describe("channel names", () => {
  it("normalizes and rejects bad names", () => {
    expect(normalizeChannelName(" Shift Handoff ")).toBe("shift-handoff");
    expect(normalizeChannelName("Shift_Handoff")).toBe("shift-handoff");
    expect(() => normalizeChannelName("x")).toThrow(/2–80/);
    expect(() => normalizeChannelName("Hello!")).toThrow(/letters, numbers, and hyphens/);
  });
});

describe("channel templates", () => {
  const templates = [
    { id: "t1", title: "shift-handoff", body: "Handing off." },
    { id: "t2", title: "welcome", body: "Welcome to the channel." },
  ];

  it("normalizes template titles", () => {
    expect(normalizeTemplateTitle(" Shift Handoff ")).toBe("shift-handoff");
    expect(() => normalizeTemplateTitle("x")).toThrow(/required/i);
  });

  it("matches slash commands and title prefixes", () => {
    expect(matchChannelTemplates("/shift", templates).map((row) => row.id)).toEqual(["t1"]);
    expect(matchChannelTemplates("/shift-handoff", templates).map((row) => row.id)).toEqual([
      "t1",
    ]);
    expect(matchChannelTemplates("/", templates).map((row) => row.id)).toEqual(["t1", "t2"]);
    expect(matchChannelTemplates("wel", templates).map((row) => row.id)).toEqual(["t2"]);
    expect(matchChannelTemplates("hello", templates)).toEqual([]);
    expect(matchChannelTemplates("", templates)).toEqual([]);
  });
});

describe("DM pairs", () => {
  it("sorts ids and rejects self", () => {
    expect(sortPair("b", "a")).toEqual({ userIdLow: "a", userIdHigh: "b" });
    expect(() => sortPair("a", "a")).toThrow(/yourself/);
  });
});

describe("mentions", () => {
  const members = [
    { id: "u1", name: "Ada Admin", employeeId: "1001" },
    { id: "u2", name: "Eli Exec", employeeId: "2061" },
  ];
  it("parses @all only when allowed", () => {
    expect(parseMentions({ body: "hello @all", members, allowAll: true }).mentionAll).toBe(true);
    expect(parseMentions({ body: "hello @all", members, allowAll: false }).mentionAll).toBe(false);
  });
  it("matches employeeId and name, leaves unmatched tokens", () => {
    const parsed = parseMentions({ body: "see @2061 and @nobody", members, allowAll: false });
    expect(parsed.userIds).toEqual(["u2"]);
  });
  it("matches hyphenated unique names", () => {
    const parsed = parseMentions({ body: "ping @Ada-Admin", members, allowAll: false });
    expect(parsed.userIds).toEqual(["u1"]);
  });
  it("matches unique first names", () => {
    const parsed = parseMentions({ body: "ping @Ada", members, allowAll: false });
    expect(parsed.userIds).toEqual(["u1"]);
  });
  it("skips ambiguous first names", () => {
    const withTwoAdas = [...members, { id: "u3", name: "Ada Other", employeeId: "3001" }];
    const parsed = parseMentions({
      body: "ping @Ada and @nobody",
      members: withTwoAdas,
      allowAll: false,
    });
    expect(parsed.userIds).toEqual([]);
  });
});

describe("message formatting", () => {
  it("wraps inline selections", () => {
    expect(applyInlineFormat("hello world", 0, 5, "*", "*", "bold")).toEqual({
      value: "*hello* world",
      selectionStart: 1,
      selectionEnd: 6,
    });
  });

  it("prefixes selected lines for lists and quotes", () => {
    expect(
      applyLinePrefix("one\ntwo", 0, 7, () => "- ").value,
    ).toBe("- one\n- two");
    expect(
      applyLinePrefix("one\ntwo", 0, 7, (index) => `${index + 1}. `).value,
    ).toBe("1. one\n2. two");
    expect(
      applyLinePrefix("one\ntwo", 0, 7, () => "> ").value,
    ).toBe("> one\n> two");
  });

  it("inserts slack-style links", () => {
    expect(
      applyLinkFormat("hello", 0, 0, "https://tuuo.test", "TUUO").value,
    ).toBe("<https://tuuo.test|TUUO>hello");
    expect(isSafeMessageLink("https://tuuo.test/path")).toBe(true);
    expect(isSafeMessageLink("javascript:alert(1)")).toBe(false);
    expect(isSafeMessageLink("data:text/html,unsafe")).toBe(false);
    expect(
      applyLinkFormat("hello", 0, 0, "javascript:alert(1)", "Unsafe"),
    ).toEqual({ value: "hello", selectionStart: 0, selectionEnd: 0 });
  });

  it("splits body blocks", () => {
    expect(
      splitMessageBodyBlocks("> quote\n- one\n1. first\n2. second\nplain"),
    ).toEqual([
      { type: "quote", lines: ["quote"] },
      { type: "bullet", items: ["one"] },
      { type: "ordered", items: ["first", "second"] },
      { type: "paragraph", lines: ["plain"] },
    ]);
  });

  it("generates an HTML subset without treating the input as HTML", () => {
    expect(messageBodyToHtml("*bold* and _italic_")).toBe(
      "<p><strong>bold</strong> and <em>italic</em></p>",
    );
    expect(messageBodyToHtml("*<script>alert(1)</script>*")).toBe(
      "<p><strong>&lt;script&gt;alert(1)&lt;/script&gt;</strong></p>",
    );
    expect(messageBodyToHtml("- one\n- two")).toBe(
      "<ul><li>one</li><li>two</li></ul>",
    );
  });
});

describe("message drafts", () => {
  it("builds stable draft keys per conversation and thread", () => {
    expect(messageDraftKey("c1")).toBe("c1:root");
    expect(messageDraftKey("c1", "thread-1")).toBe("c1:thread-1");
  });
});

describe("mention typeahead", () => {
  const members = [
    { id: "u1", name: "Ada Admin", employeeId: "1001" },
    { id: "u2", name: "Eli Exec", employeeId: "2061" },
  ];

  it("opens at @ with an empty query", () => {
    expect(detectActiveMention("hello @", 7)).toEqual({ atIndex: 6, query: "" });
    expect(detectActiveMention("@", 1)).toEqual({ atIndex: 0, query: "" });
  });

  it("tracks the query while typing after @", () => {
    expect(detectActiveMention("hey @ad", 7)).toEqual({ atIndex: 4, query: "ad" });
  });

  it("does not open inside an email address", () => {
    expect(detectActiveMention("mail@company", 12)).toBeNull();
  });

  it("lists everyone and @all on an empty query", () => {
    const options = buildMentionOptions({
      members,
      query: "",
      allowAll: true,
    });
    expect(options.map((option) => option.insert)).toEqual([
      "@all",
      "@Ada",
      "@Eli",
    ]);
  });

  it("filters members as the query grows", () => {
    expect(
      buildMentionOptions({ members, query: "el", allowAll: false }).map(
        (option) => option.name,
      ),
    ).toEqual(["Eli Exec"]);
  });

  it("replaces the active mention token on pick", () => {
    expect(replaceActiveMention("hello @ad", 9, "@Ada")).toEqual({
      value: "hello @Ada ",
      cursor: 11,
    });
  });
});

describe("unread", () => {
  const t1 = new Date("2026-08-22T04:00:00.000Z");
  const t2 = new Date("2026-08-22T05:00:00.000Z");
  it("is unread when lastReadAt is null and there is another person's message", () => {
    expect(isConversationUnread({ lastReadAt: null, otherCreatedAt: t1 })).toBe(true);
  });
  it("is unread only when otherCreatedAt is after lastReadAt", () => {
    expect(isConversationUnread({ lastReadAt: t2, otherCreatedAt: t1 })).toBe(false);
    expect(isConversationUnread({ lastReadAt: t1, otherCreatedAt: t2 })).toBe(true);
  });
});
