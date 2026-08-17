import { describe, expect, it } from "vitest";

import {
  CLOCK_GRACE_MINUTES,
  attendanceTags,
  formatDurationMinutes,
  isLate,
  isLeftEarly,
  isWithinPresentWindow,
  lateDurationMinutes,
  leftEarlyDurationMinutes,
  shiftWindow,
  workingMinutes,
} from "../../lib/attendance/domain/clock";
import { addUtcDays, parseDateKey } from "../../lib/hr/calendar";

const monday = parseDateKey("2026-08-17");

describe("attendance shift windows in Asia/Dhaka", () => {
  it("maps Morning 07:00–15:00 onto UTC instants", () => {
    const window = shiftWindow(monday, "07:00", "15:00");
    expect(CLOCK_GRACE_MINUTES).toBe(15);
    expect(window.start.toISOString()).toBe("2026-08-17T01:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-08-17T09:00:00.000Z");
    expect(window.presentOpensAt.toISOString()).toBe("2026-08-17T00:45:00.000Z");
  });

  it("spans overnight Night onto the next calendar day", () => {
    const window = shiftWindow(monday, "23:00", "07:00");
    expect(window.start.toISOString()).toBe("2026-08-17T17:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-08-18T01:00:00.000Z");
    expect(addUtcDays(monday, 1)).toEqual(parseDateKey("2026-08-18"));
  });
});

describe("late and left-early grace", () => {
  const morning = shiftWindow(monday, "07:00", "15:00");

  it("is not late at shift start plus 15 minutes, and is late after that", () => {
    expect(isLate(new Date("2026-08-17T01:15:00.000Z"), morning)).toBe(false);
    expect(isLate(new Date("2026-08-17T01:16:00.000Z"), morning)).toBe(true);
    expect(lateDurationMinutes(new Date("2026-08-17T01:22:00.000Z"), morning)).toBe(
      22,
    );
  });

  it("is not left early at shift end minus 15 minutes, and is left early before that", () => {
    expect(isLeftEarly(new Date("2026-08-17T08:45:00.000Z"), morning)).toBe(
      false,
    );
    expect(isLeftEarly(new Date("2026-08-17T08:44:00.000Z"), morning)).toBe(
      true,
    );
    expect(
      leftEarlyDurationMinutes(new Date("2026-08-17T08:30:00.000Z"), morning),
    ).toBe(30);
  });

  it("allows Present from 15 minutes before start through shift end", () => {
    expect(
      isWithinPresentWindow(new Date("2026-08-17T00:44:00.000Z"), morning),
    ).toBe(false);
    expect(
      isWithinPresentWindow(new Date("2026-08-17T00:45:00.000Z"), morning),
    ).toBe(true);
    expect(
      isWithinPresentWindow(new Date("2026-08-17T09:00:00.000Z"), morning),
    ).toBe(true);
    expect(
      isWithinPresentWindow(new Date("2026-08-17T09:01:00.000Z"), morning),
    ).toBe(false);
  });
});

describe("working duration and tags", () => {
  const morning = shiftWindow(monday, "07:00", "15:00");

  it("formats minutes as compact hours and minutes", () => {
    expect(formatDurationMinutes(22)).toBe("22m");
    expect(formatDurationMinutes(65)).toBe("1h 5m");
    expect(formatDurationMinutes(480)).toBe("8h");
  });

  it("counts working minutes from clock-in to sign-off", () => {
    expect(
      workingMinutes(
        new Date("2026-08-17T01:05:00.000Z"),
        new Date("2026-08-17T09:00:00.000Z"),
      ),
    ).toBe(475);
  });

  it("builds Late, Left early, and On leave tags with durations", () => {
    expect(
      attendanceTags({
        clockInAt: new Date("2026-08-17T01:22:00.000Z"),
        signOffAt: new Date("2026-08-17T08:30:00.000Z"),
        hasApprovedLeave: false,
        window: morning,
      }),
    ).toEqual(["Late 22m", "Left early 30m"]);
    expect(
      attendanceTags({
        clockInAt: null,
        signOffAt: null,
        hasApprovedLeave: true,
        window: morning,
      }),
    ).toEqual(["On leave"]);
  });
});
