import { describe, expect, it } from "vitest";

import {
  PRESENCE_TTL_MS,
  formatPresenceLine,
  isFreshPresence,
  ticketPresenceView,
} from "../../lib/tickets/domain/presence";

describe("ticket presence freshness", () => {
  it("treats a row updated within 20 seconds as fresh", () => {
    const now = new Date("2026-08-22T00:00:20.000Z");
    const updatedAt = new Date("2026-08-22T00:00:01.000Z");
    expect(PRESENCE_TTL_MS).toBe(20_000);
    expect(isFreshPresence(updatedAt, now)).toBe(true);
  });

  it("ignores a row older than 20 seconds", () => {
    const now = new Date("2026-08-22T00:00:21.000Z");
    const updatedAt = new Date("2026-08-22T00:00:00.000Z");
    expect(isFreshPresence(updatedAt, now)).toBe(false);
  });

  it("uses the spec banner copy", () => {
    expect(
      formatPresenceLine({ name: "Ada Khan", state: "VIEWING" }),
    ).toBe("Ada Khan is viewing this ticket");
    expect(
      formatPresenceLine({ name: "Ada Khan", state: "REPLYING" }),
    ).toBe("Ada Khan is drafting a reply");
  });

  it("blocks send from presence state, not from banner copy", () => {
    const view = ticketPresenceView([
      { name: "Ada Khan", state: "VIEWING" },
      { name: "Ben Cole", state: "REPLYING" },
    ]);
    expect(view.lines).toEqual([
      "Ada Khan is viewing this ticket",
      "Ben Cole is drafting a reply",
    ]);
    expect(view.replyBlocked).toBe(true);
    expect(
      ticketPresenceView([{ name: "Ada Khan", state: "VIEWING" }])
        .replyBlocked,
    ).toBe(false);
  });
});
