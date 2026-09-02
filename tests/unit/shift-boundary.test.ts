import { describe, expect, it } from "vitest";

import {
  AUTO_SIGN_OFF_GRACE_MS,
  assignedOvertimeEndsAt,
  autoSignOffDueAt,
  isAutoSignOffDue,
  isOvertimeRunActive,
} from "../../lib/attendance/domain/shift-boundary";

const shiftEnd = new Date("2026-08-17T09:00:00.000Z");

describe("overtime run activity", () => {
  it("treats assigned overtime as active only until startedAt plus extra minutes", () => {
    const startedAt = shiftEnd;
    const run = {
      source: "ASSIGNED" as const,
      startedAt,
      endedAt: null,
      extraMinutes: 150,
    };
    expect(assignedOvertimeEndsAt(startedAt, 150).toISOString()).toBe(
      "2026-08-17T11:30:00.000Z",
    );
    expect(isOvertimeRunActive(run, new Date("2026-08-17T11:29:00.000Z"))).toBe(
      true,
    );
    expect(isOvertimeRunActive(run, new Date("2026-08-17T11:30:00.000Z"))).toBe(
      false,
    );
  });

  it("keeps self-started overtime active until endedAt is set", () => {
    const run = {
      source: "AUTO" as const,
      startedAt: shiftEnd,
      endedAt: null,
      extraMinutes: 0,
    };
    expect(isOvertimeRunActive(run, new Date("2026-08-17T20:00:00.000Z"))).toBe(
      true,
    );
    expect(
      isOvertimeRunActive(
        { ...run, endedAt: new Date("2026-08-17T10:00:00.000Z") },
        new Date("2026-08-17T10:01:00.000Z"),
      ),
    ).toBe(false);
  });
});

describe("30-minute auto sign-off due time", () => {
  it("is 30 minutes after shift end when overtime never started", () => {
    expect(AUTO_SIGN_OFF_GRACE_MS).toBe(30 * 60 * 1000);
    expect(
      autoSignOffDueAt({ shiftEnd, overtime: null })?.toISOString(),
    ).toBe("2026-08-17T09:30:00.000Z");
    expect(
      isAutoSignOffDue({
        shiftEnd,
        overtime: null,
        now: new Date("2026-08-17T09:29:59.000Z"),
      }),
    ).toBe(false);
    expect(
      isAutoSignOffDue({
        shiftEnd,
        overtime: null,
        now: new Date("2026-08-17T09:30:00.000Z"),
      }),
    ).toBe(true);
  });

  it("waits until assigned overtime hours elapse, then 30 minutes", () => {
    const overtime = {
      source: "ASSIGNED" as const,
      startedAt: shiftEnd,
      endedAt: null,
      extraMinutes: 150,
    };
    expect(
      autoSignOffDueAt({ shiftEnd, overtime })?.toISOString(),
    ).toBe("2026-08-17T12:00:00.000Z");
    expect(
      isAutoSignOffDue({
        shiftEnd,
        overtime,
        now: new Date("2026-08-17T11:30:00.000Z"),
      }),
    ).toBe(false);
    expect(
      isAutoSignOffDue({
        shiftEnd,
        overtime,
        now: new Date("2026-08-17T12:00:00.000Z"),
      }),
    ).toBe(true);
  });

  it("does not schedule auto sign-off while self-started overtime is running", () => {
    const overtime = {
      source: "AUTO" as const,
      startedAt: shiftEnd,
      endedAt: null,
      extraMinutes: 0,
    };
    expect(autoSignOffDueAt({ shiftEnd, overtime })).toBeNull();
    expect(
      isAutoSignOffDue({
        shiftEnd,
        overtime,
        now: new Date("2026-08-17T20:00:00.000Z"),
      }),
    ).toBe(false);
  });
});
