import { describe, expect, it } from "vitest";

import { parseDateKey } from "../../lib/hr/calendar";
import {
  compareWeekAssignments,
  patternFromSlots,
  workDateForWeekday,
} from "../../lib/roster/domain/standing-plan";

describe("standing next-week plan", () => {
  it("maps a Monday week start to UTC weekdays", () => {
    const weekStart = parseDateKey("2026-08-17");
    expect(workDateForWeekday(weekStart, 1)).toEqual(parseDateKey("2026-08-17"));
    expect(workDateForWeekday(weekStart, 5)).toEqual(parseDateKey("2026-08-21"));
    expect(workDateForWeekday(weekStart, 0)).toEqual(parseDateKey("2026-08-23"));
  });

  it("treats the same people and shifts on matching weekdays as same as current week", () => {
    expect(
      compareWeekAssignments(
        [
          { userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-17" },
          { userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-18" },
        ],
        [
          { userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-24" },
          { userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-25" },
        ],
      ),
    ).toBe("same_as_current");
  });

  it("treats an extra or missing assignment as modified", () => {
    expect(
      compareWeekAssignments(
        [{ userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-17" }],
        [],
      ),
    ).toBe("modified");
    expect(
      compareWeekAssignments(
        [{ userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-17" }],
        [{ userId: "exec-2", shiftId: "shift-morning", workDate: "2026-08-24" }],
      ),
    ).toBe("modified");
  });

  it("builds unique person-and-weekday pattern rows from week slots", () => {
    expect(
      patternFromSlots([
        { userId: "exec-1", shiftId: "shift-morning", workDate: "2026-08-17" },
        { userId: "exec-1", shiftId: "shift-evening", workDate: "2026-08-17" },
        { userId: "exec-2", shiftId: "shift-night", workDate: "2026-08-23" },
      ]),
    ).toEqual([
      { userId: "exec-1", shiftId: "shift-evening", weekday: 1 },
      { userId: "exec-2", shiftId: "shift-night", weekday: 0 },
    ]);
  });
});
