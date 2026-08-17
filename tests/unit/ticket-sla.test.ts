import { describe, expect, it } from "vitest";

import {
  applySlaStatusChange,
  createSlaClock,
  evaluateSla,
  recordFirstResponse,
} from "../../lib/tickets/domain/sla";

describe("ticket SLA clocks", () => {
  const startedAt = new Date("2026-08-16T00:00:00.000Z");

  it("uses the approved first-response and resolution windows", () => {
    const critical = createSlaClock("CRITICAL", startedAt);
    expect(critical.firstResponseDueAt.toISOString()).toBe(
      "2026-08-16T00:15:00.000Z",
    );
    expect(critical.resolutionDueAt.toISOString()).toBe(
      "2026-08-16T04:00:00.000Z",
    );

    const low = createSlaClock("LOW", startedAt);
    expect(low.firstResponseDueAt.toISOString()).toBe(
      "2026-08-16T08:00:00.000Z",
    );
    expect(low.resolutionDueAt.toISOString()).toBe("2026-08-19T00:00:00.000Z");
  });

  it("pauses only while waiting on the customer", () => {
    const clock = createSlaClock("HIGH", startedAt);
    const paused = applySlaStatusChange(
      clock,
      "IN_PROGRESS",
      "PENDING_CUSTOMER",
      new Date("2026-08-16T01:00:00.000Z"),
    );
    const resumed = applySlaStatusChange(
      paused,
      "PENDING_CUSTOMER",
      "IN_PROGRESS",
      new Date("2026-08-16T03:00:00.000Z"),
    );

    expect(paused.pausedAt?.toISOString()).toBe("2026-08-16T01:00:00.000Z");
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.pausedMs).toBe(2 * 60 * 60 * 1000);
    expect(
      evaluateSla(paused, new Date("2026-08-16T10:00:00.000Z"))
        .firstResponseBreached,
    ).toBe(true);
  });

  it("records first response once and detects a late resolution", () => {
    const clock = recordFirstResponse(
      createSlaClock("CRITICAL", startedAt),
      new Date("2026-08-16T00:10:00.000Z"),
    );
    const resolved = applySlaStatusChange(
      clock,
      "IN_PROGRESS",
      "RESOLVED",
      new Date("2026-08-16T05:00:00.000Z"),
    );
    const snapshot = evaluateSla(resolved, new Date("2026-08-16T05:00:00.000Z"));

    expect(snapshot.firstResponseBreached).toBe(false);
    expect(snapshot.resolutionBreached).toBe(true);
  });
});
