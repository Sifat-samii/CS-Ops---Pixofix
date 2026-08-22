import { describe, expect, it } from "vitest";

import { pickOnlineAssignee } from "../../lib/availability/domain/pick";

const earlier = new Date("2026-08-21T01:00:00.000Z");
const later = new Date("2026-08-21T02:00:00.000Z");

describe("pickOnlineAssignee", () => {
  it("returns null when nobody is Online", () => {
    expect(pickOnlineAssignee([])).toBeNull();
  });

  it("gives the next ticket to the Online executive with the fewest open tickets", () => {
    expect(
      pickOnlineAssignee([
        { userId: "a", name: "Ada", openCount: 3, onlineSince: earlier },
        { userId: "b", name: "Ben", openCount: 1, onlineSince: later },
      ])?.userId,
    ).toBe("b");
  });

  it("breaks an open-count tie with the longest current Online interval", () => {
    expect(
      pickOnlineAssignee([
        { userId: "a", name: "Ada", openCount: 1, onlineSince: later },
        { userId: "b", name: "Ben", openCount: 1, onlineSince: earlier },
      ])?.userId,
    ).toBe("b");
  });

  it("breaks a remaining tie by name", () => {
    expect(
      pickOnlineAssignee([
        { userId: "z", name: "Zed", openCount: 0, onlineSince: earlier },
        { userId: "a", name: "Ada", openCount: 0, onlineSince: earlier },
      ])?.userId,
    ).toBe("a");
  });
});
