import { describe, expect, it } from "vitest";

import { hasUnreadInbound } from "../../lib/tickets/domain/read-cursor";

describe("hasUnreadInbound", () => {
  const inbound = new Date("2026-08-23T10:00:00.000Z");
  const earlier = new Date("2026-08-23T09:00:00.000Z");

  it("is unread when there is inbound mail and no cursor", () => {
    expect(hasUnreadInbound({ latestInboundAt: inbound, lastReadAt: null })).toBe(
      true,
    );
  });

  it("is unread when inbound is newer than the cursor", () => {
    expect(
      hasUnreadInbound({ latestInboundAt: inbound, lastReadAt: earlier }),
    ).toBe(true);
  });

  it("is read when the cursor covers the latest inbound", () => {
    expect(hasUnreadInbound({ latestInboundAt: inbound, lastReadAt: inbound })).toBe(
      false,
    );
    expect(
      hasUnreadInbound({
        latestInboundAt: inbound,
        lastReadAt: new Date("2026-08-23T11:00:00.000Z"),
      }),
    ).toBe(false);
  });

  it("is read when there is no inbound mail", () => {
    expect(hasUnreadInbound({ latestInboundAt: null, lastReadAt: null })).toBe(
      false,
    );
  });
});
