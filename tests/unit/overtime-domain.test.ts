import { describe, expect, it } from "vitest";

import { OVERTIME_ERRORS } from "../../lib/overtime/domain/errors";
import {
  formatOvertimeHours,
  hoursToExtraMinutes,
  overtimePersonDayKey,
  overtimePersonShiftKey,
  sumOvertimeMinutesByPersonDay,
} from "../../lib/overtime/domain/hours";

describe("overtime extra hours", () => {
  it("converts 0.5-hour steps into minutes and formats them back", () => {
    expect(hoursToExtraMinutes(0.5)).toBe(30);
    expect(hoursToExtraMinutes(2)).toBe(120);
    expect(hoursToExtraMinutes(2.5)).toBe(150);
    expect(hoursToExtraMinutes(12)).toBe(720);
    expect(formatOvertimeHours(30)).toBe("0.5");
    expect(formatOvertimeHours(120)).toBe("2");
    expect(formatOvertimeHours(150)).toBe("2.5");
  });

  it("rejects hours outside the 0.5 to 12 range or off the 0.5 step", () => {
    expect(() => hoursToExtraMinutes(0)).toThrow(OVERTIME_ERRORS.INVALID_HOURS);
    expect(() => hoursToExtraMinutes(0.25)).toThrow(OVERTIME_ERRORS.INVALID_HOURS);
    expect(() => hoursToExtraMinutes(12.5)).toThrow(OVERTIME_ERRORS.INVALID_HOURS);
    expect(() => hoursToExtraMinutes(Number.NaN)).toThrow(
      OVERTIME_ERRORS.INVALID_HOURS,
    );
  });

  it("sums approved overtime minutes per person, date, and shift", () => {
    expect(
      sumOvertimeMinutesByPersonDay([
        {
          userId: "u1",
          workDate: "2026-08-17",
          shiftId: "shift-morning",
          extraMinutes: 150,
        },
        {
          userId: "u1",
          workDate: "2026-08-17",
          shiftId: "shift-morning",
          extraMinutes: 60,
        },
        {
          userId: "u1",
          workDate: "2026-08-17",
          shiftId: "shift-evening",
          extraMinutes: 30,
        },
      ]),
    ).toEqual([
      {
        userId: "u1",
        workDate: "2026-08-17",
        shiftId: "shift-morning",
        extraMinutes: 210,
      },
      {
        userId: "u1",
        workDate: "2026-08-17",
        shiftId: "shift-evening",
        extraMinutes: 30,
      },
    ]);
    expect(overtimePersonDayKey("u1", "2026-08-17")).toBe("u1:2026-08-17");
    expect(overtimePersonShiftKey("u1", "2026-08-17", "shift-morning")).toBe(
      "u1:2026-08-17:shift-morning",
    );
  });
});
