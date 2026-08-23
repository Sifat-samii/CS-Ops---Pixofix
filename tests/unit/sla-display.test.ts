import { describe, expect, it } from "vitest";

import { slaDisplayState } from "../../lib/tickets/domain/sla-display";

describe("slaDisplayState", () => {
  // 100-minute window: startedAt → dueAt
  const startedAt = new Date("2026-08-23T10:00:00.000Z");
  const dueAt = new Date("2026-08-23T11:40:00.000Z");

  it("returns healthy when more than 50% of the window remains", () => {
    // 60 minutes left of 100 → 60%
    const now = new Date("2026-08-23T10:40:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "healthy",
    );
  });

  it("returns warning when 25–50% of the window remains", () => {
    // 40 minutes left of 100 → 40%
    const now = new Date("2026-08-23T11:00:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "warning",
    );
  });

  it("returns critical when less than 25% of the window remains", () => {
    // 20 minutes left of 100 → 20%
    const now = new Date("2026-08-23T11:20:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "critical",
    );
  });

  it("returns breached when past due", () => {
    const now = new Date("2026-08-23T11:45:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "breached",
    );
  });

  it("returns breached when the breached flag is set even before due", () => {
    const now = new Date("2026-08-23T10:40:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: true })).toBe(
      "breached",
    );
  });

  it("treats exactly 50% remaining as warning", () => {
    const now = new Date("2026-08-23T10:50:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "warning",
    );
  });

  it("treats exactly 25% remaining as warning", () => {
    const now = new Date("2026-08-23T11:15:00.000Z");
    expect(slaDisplayState({ dueAt, now, startedAt, breached: false })).toBe(
      "warning",
    );
  });
});
