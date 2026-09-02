import { describe, expect, it } from "vitest";

import { pickNextAutoAssignTicket } from "../../lib/tickets/domain/auto-assign";

describe("pickNextAutoAssignTicket", () => {
  it("returns null when the queue is empty", () => {
    expect(pickNextAutoAssignTicket([])).toBeNull();
  });

  it("picks Critical before an older Low ticket", () => {
    const olderLow = {
      id: "low",
      priority: "LOW",
      createdAt: new Date("2026-09-01T08:00:00.000Z"),
    };
    const newerCritical = {
      id: "crit",
      priority: "CRITICAL",
      createdAt: new Date("2026-09-01T10:00:00.000Z"),
    };
    expect(pickNextAutoAssignTicket([olderLow, newerCritical])?.id).toBe("crit");
  });

  it("breaks a priority tie with the oldest createdAt, then id", () => {
    const later = {
      id: "b",
      priority: "HIGH",
      createdAt: new Date("2026-09-01T11:00:00.000Z"),
    };
    const earlier = {
      id: "a",
      priority: "HIGH",
      createdAt: new Date("2026-09-01T09:00:00.000Z"),
    };
    expect(pickNextAutoAssignTicket([later, earlier])?.id).toBe("a");
  });
});
