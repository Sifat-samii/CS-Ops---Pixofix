import { describe, expect, it } from "vitest";
import {
  MAX_MESSAGE_CHARS,
  isConversationUnread,
  normalizeChannelName,
  parseMentions,
  sortPair,
} from "../../lib/messages/domain";

describe("channel names", () => {
  it("normalizes and rejects bad names", () => {
    expect(normalizeChannelName(" Shift Handoff ")).toBe("shift-handoff");
    expect(normalizeChannelName("Shift_Handoff")).toBe("shift-handoff");
    expect(() => normalizeChannelName("x")).toThrow(/2–80/);
    expect(() => normalizeChannelName("Hello!")).toThrow(/letters, numbers, and hyphens/);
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
