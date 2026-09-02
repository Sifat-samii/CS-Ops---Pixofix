import { describe, expect, it } from "vitest";

import {
  applyPlayBoosts,
  boostWhy,
  capPlayList,
  clockRemainingMs,
  isClientOfficeClosing,
  isLiveDeskStatus,
  LIVE_DESK_STATUSES,
  OVERLOADED_LIVE_COUNT,
  rankPlayList,
} from "../../lib/tickets/domain/desk-play";
import type { PlayRankInput } from "../../lib/tickets/domain/desk-play";

const now = new Date("2026-09-01T08:00:00.000Z"); // 14:00 Dhaka Tuesday-ish; tests that need TZ pass explicit iana+now

function ticket(partial: Partial<PlayRankInput> & Pick<PlayRankInput, "id">): PlayRankInput {
  return {
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z"),
    resolutionDueAt: new Date("2026-09-02T08:00:00.000Z"),
    firstRespondedAt: null,
    clientDueAt: null,
    unreadInbound: false,
    category: "COMMUNICATION",
    houseAccount: false,
    ianaTimeZone: null,
    ...partial,
  };
}

describe("isLiveDeskStatus", () => {
  it("treats only New and Open as live", () => {
    expect([...LIVE_DESK_STATUSES]).toEqual(["NEW", "OPEN"]);
    expect(isLiveDeskStatus("NEW")).toBe(true);
    expect(isLiveDeskStatus("OPEN")).toBe(true);
    expect(isLiveDeskStatus("PENDING_CUSTOMER")).toBe(false);
    expect(isLiveDeskStatus("ON_HOLD")).toBe(false);
    expect(isLiveDeskStatus("RESOLVED")).toBe(false);
  });
});

describe("OVERLOADED_LIVE_COUNT", () => {
  it("flags Admin floor overload at eight live tickets", () => {
    expect(OVERLOADED_LIVE_COUNT).toBe(8);
  });
});

describe("clockRemainingMs", () => {
  it("uses first-response due when firstRespondedAt is null", () => {
    const row = ticket({
      id: "a",
      firstResponseDueAt: new Date("2026-09-01T09:00:00.000Z"),
    });
    expect(clockRemainingMs(row, now)).toBe(60 * 60 * 1000);
  });

  it("uses the sooner of SLA and clientDueAt", () => {
    const row = ticket({
      id: "a",
      firstRespondedAt: now,
      resolutionDueAt: new Date("2026-09-01T12:00:00.000Z"),
      clientDueAt: new Date("2026-09-01T09:00:00.000Z"),
    });
    expect(clockRemainingMs(row, now)).toBe(60 * 60 * 1000);
  });

  it("ignores clientDueLabel-only (null clientDueAt)", () => {
    const row = ticket({
      id: "a",
      firstResponseDueAt: new Date("2026-09-01T10:00:00.000Z"),
      clientDueAt: null,
    });
    expect(clockRemainingMs(row, now)).toBe(2 * 60 * 60 * 1000);
  });
});

describe("rankPlayList", () => {
  it("sorts most overdue first, then soonest remaining", () => {
    const ranked = rankPlayList(
      [
        ticket({ id: "later", firstResponseDueAt: new Date("2026-09-01T11:00:00.000Z") }),
        ticket({ id: "overdue", firstResponseDueAt: new Date("2026-09-01T07:00:00.000Z") }),
        ticket({ id: "soon", firstResponseDueAt: new Date("2026-09-01T09:00:00.000Z") }),
      ],
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["overdue", "soon", "later"]);
  });

  it("tie-breaks older createdAt then id", () => {
    const due = new Date("2026-09-01T09:00:00.000Z");
    const ranked = rankPlayList(
      [
        ticket({ id: "b", createdAt: new Date("2026-09-01T00:02:00.000Z"), firstResponseDueAt: due }),
        ticket({ id: "a", createdAt: new Date("2026-09-01T00:02:00.000Z"), firstResponseDueAt: due }),
        ticket({ id: "old", createdAt: new Date("2026-09-01T00:01:00.000Z"), firstResponseDueAt: due }),
      ],
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["old", "a", "b"]);
  });
});

describe("applyPlayBoosts", () => {
  it("never puts a non-breached boost above a breached ticket", () => {
    const ranked = applyPlayBoosts(
      rankPlayList(
        [
          ticket({ id: "ok-unread", unreadInbound: true, firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z") }),
          ticket({ id: "breach", firstResponseDueAt: new Date("2026-09-01T07:00:00.000Z") }),
        ],
        now,
      ),
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["breach", "ok-unread"]);
  });

  it("promotes at most three non-breached boosts, unread before house", () => {
    const later = new Date("2026-09-01T12:00:00.000Z");
    const ranked = applyPlayBoosts(
      rankPlayList(
        [
          ticket({ id: "plain", firstResponseDueAt: later }),
          ticket({ id: "house", houseAccount: true, firstResponseDueAt: later }),
          ticket({ id: "unread", unreadInbound: true, firstResponseDueAt: later }),
        ],
        now,
      ),
      now,
    );
    expect(ranked[0]?.id).toBe("unread");
    expect(ranked[1]?.id).toBe("house");
  });

  it("does not missing-due boost Communication", () => {
    expect(
      boostWhy(
        ticket({ id: "c", category: "COMMUNICATION", clientDueAt: null }),
        now,
      ),
    ).toBeNull();
    expect(
      boostWhy(ticket({ id: "n", category: "NEW_ORDER", clientDueAt: null }), now),
    ).toBe("Missing client due");
  });
});

describe("capPlayList", () => {
  it("keeps 12 and reports remainder", () => {
    const { items, remainder } = capPlayList(
      Array.from({ length: 15 }, (_, i) => i),
    );
    expect(items).toHaveLength(12);
    expect(remainder).toBe(3);
  });
});

describe("isClientOfficeClosing", () => {
  it("treats weekday 16:00 local as closing and 14:00 as not", () => {
    expect(
      isClientOfficeClosing(new Date("2026-08-19T20:00:00.000Z"), "America/New_York"),
    ).toBe(true);
    expect(
      isClientOfficeClosing(new Date("2026-08-19T18:00:00.000Z"), "America/New_York"),
    ).toBe(false);
  });
});
