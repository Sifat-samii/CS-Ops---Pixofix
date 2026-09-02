import { describe, expect, it } from "vitest";

import { suggestAttendanceStatus } from "../../lib/attendance/domain/status";
import {
  addUtcDays,
  calendarDateInTimeZone,
  dateKey,
  eachDayInclusive,
  eachDayOfWeek,
  isWeeklyHolidayDate,
  storedDateKey,
  nextWeekBounds,
  parseDateKey,
  clockTimeInTimeZone,
  isoWeekFromDate,
  ROSTER_TIME_ZONE,
  WEEKLY_HOLIDAY_WEEKDAY,
  weekBoundsContaining,
  weeklyHolidayDateKeysInRange,
} from "../../lib/hr/calendar";
import { rangesOverlap } from "../../lib/leave/domain/overlap";
import {
  matchesAttendanceSearch,
  matchesShiftFilter,
  summarizeAttendance,
} from "../../lib/attendance/domain/filters";
import {
  formatMonthDay,
  formatShiftClock,
  formatShiftRange,
  formatWeekdayLabel,
  formatRosterWeekHeading,
  resolveRosterWeekNumber,
} from "../../lib/hr/presenters";
import {
  parseShiftClock,
  assertShiftOrder,
  isShiftRunningAt,
  liveShiftWindows,
  liveShiftWorkDate,
  sortShiftsByStartTime,
} from "../../lib/roster/domain/shift-clock";
import { isBaseShiftId, shiftBadgeTone, shiftColumnTone } from "../../lib/roster/domain/base-shifts";
import { isShiftEligibleRole } from "../../lib/roster/domain/eligibility";
import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";

describe("roster calendar in Asia/Dhaka", () => {
  it("maps a UTC instant after midnight Dhaka onto the Dhaka calendar date", () => {
    const mondayDhaka = calendarDateInTimeZone(
      new Date("2026-08-16T20:00:00.000Z"),
    );
    expect(ROSTER_TIME_ZONE).toBe("Asia/Dhaka");
    expect(mondayDhaka).toEqual(new Date(Date.UTC(2026, 7, 17)));
    expect(dateKey(mondayDhaka)).toBe("2026-08-17");
  });

  it("keeps Sunday evening Dhaka on Sunday, not the next UTC day", () => {
    const sundayDhaka = calendarDateInTimeZone(
      new Date("2026-08-16T17:00:00.000Z"),
    );
    expect(sundayDhaka).toEqual(new Date(Date.UTC(2026, 7, 16)));
    expect(weekBoundsContaining(sundayDhaka)).toEqual({
      weekStart: new Date(Date.UTC(2026, 7, 10)),
      weekEnd: new Date(Date.UTC(2026, 7, 16)),
    });
  });

  it("uses Monday–Sunday weeks and a seven-day next-week clone window", () => {
    const monday = new Date(Date.UTC(2026, 7, 17));
    const current = weekBoundsContaining(monday);
    expect(current).toEqual({
      weekStart: new Date(Date.UTC(2026, 7, 17)),
      weekEnd: new Date(Date.UTC(2026, 7, 23)),
    });
    expect(nextWeekBounds(current)).toEqual({
      weekStart: new Date(Date.UTC(2026, 7, 24)),
      weekEnd: new Date(Date.UTC(2026, 7, 30)),
    });
    expect(eachDayOfWeek(current.weekStart).map(dateKey)).toEqual([
      "2026-08-17",
      "2026-08-18",
      "2026-08-19",
      "2026-08-20",
      "2026-08-21",
      "2026-08-22",
      "2026-08-23",
    ]);
    expect(eachDayInclusive(monday, new Date(Date.UTC(2026, 7, 19))).map(dateKey)).toEqual([
      "2026-08-17",
      "2026-08-18",
      "2026-08-19",
    ]);
    expect(addUtcDays(monday, 7)).toEqual(new Date(Date.UTC(2026, 7, 24)));
    expect(parseDateKey("2026-08-17")).toEqual(monday);
    expect(WEEKLY_HOLIDAY_WEEKDAY).toBe(0);
    expect(isWeeklyHolidayDate(parseDateKey("2026-08-21"))).toBe(false);
    expect(isWeeklyHolidayDate(parseDateKey("2026-08-22"))).toBe(false);
    expect(isWeeklyHolidayDate(parseDateKey("2026-08-23"))).toBe(true);
    expect(
      isWeeklyHolidayDate(parseDateKey("2026-08-23"), new Set(["2026-08-23"])),
    ).toBe(false);
    expect(weeklyHolidayDateKeysInRange(current.weekStart, current.weekEnd)).toEqual([
      "2026-08-23",
    ]);
    expect(
      weeklyHolidayDateKeysInRange(
        current.weekStart,
        current.weekEnd,
        new Set(["2026-08-23"]),
      ),
    ).toEqual([]);
    expect(() => parseDateKey("17-08-2026")).toThrow(/date/i);
    expect(storedDateKey(parseDateKey("2026-08-28"))).toBe("2026-08-28");
    expect(storedDateKey(new Date("2026-08-28T18:00:00.000Z"))).toBe(
      "2026-08-29",
    );
  });

  it("maps roster Monday weeks to ISO week numbers", () => {
    expect(isoWeekFromDate(parseDateKey("2026-08-17"))).toEqual({
      isoWeekYear: 2026,
      isoWeek: 34,
    });
    expect(isoWeekFromDate(parseDateKey("2026-01-01"))).toEqual({
      isoWeekYear: 2026,
      isoWeek: 1,
    });
  });

  it("derives the week number from weekStart when stored isoWeek is missing", () => {
    expect(
      resolveRosterWeekNumber({ weekStart: "2026-08-17", isoWeek: undefined }),
    ).toBe(34);
    expect(
      formatRosterWeekHeading({
        weekStart: "2026-08-17",
        weekEnd: "2026-08-23",
        isoWeek: undefined,
      }),
    ).toBe("Week 34 · Mon 17 Aug – Sun 23 Aug");
  });

  it("reads the Dhaka clock of day from a UTC instant", () => {
    expect(clockTimeInTimeZone(new Date("2026-08-17T04:00:00.000Z"))).toBe(
      "10:00",
    );
    expect(clockTimeInTimeZone(new Date("2026-08-17T09:00:00.000Z"))).toBe(
      "15:00",
    );
    expect(clockTimeInTimeZone(new Date("2026-08-17T17:00:00.000Z"))).toBe(
      "23:00",
    );
  });
});

describe("leave range overlap", () => {
  it("treats touching and covering ranges as overlapping", () => {
    const start = new Date(Date.UTC(2026, 7, 17));
    const mid = new Date(Date.UTC(2026, 7, 19));
    const end = new Date(Date.UTC(2026, 7, 21));
    expect(rangesOverlap(start, mid, mid, end)).toBe(true);
    expect(rangesOverlap(start, end, mid, mid)).toBe(true);
    expect(
      rangesOverlap(start, mid, new Date(Date.UTC(2026, 7, 20)), end),
    ).toBe(false);
  });
});

describe("attendance suggestion", () => {
  it("prefers approved leave over a rostered shift, then roster, and skips unassigned days", () => {
    expect(
      suggestAttendanceStatus({ hasApprovedLeave: true, isRostered: true }),
    ).toBe("LEAVE");
    expect(
      suggestAttendanceStatus({ hasApprovedLeave: false, isRostered: true }),
    ).toBe("ABSENT");
    expect(
      suggestAttendanceStatus({ hasApprovedLeave: false, isRostered: false }),
    ).toBeNull();
  });

  it("filters search, shift, and status counts for the dashboard", () => {
    expect(matchesAttendanceSearch("E2E Executive", "1510", "exec")).toBe(true);
    expect(matchesAttendanceSearch("E2E Executive", "1510", "2061")).toBe(false);
    expect(matchesShiftFilter(null, "all")).toBe(true);
    expect(matchesShiftFilter(null, "shift-morning")).toBe(false);
    expect(matchesShiftFilter("shift-morning", "shift-morning")).toBe(true);
    expect(summarizeAttendance(["PRESENT", "ABSENT", "LEAVE", "PRESENT"])).toEqual({
      present: 2,
      absent: 1,
      leave: 1,
    });
  });
});

describe("named shift clocks", () => {
  it("accepts 24-hour HH:mm times, including overnight Night, and rejects invalid clocks", () => {
    expect(parseShiftClock("09:00")).toBe("09:00");
    expect(parseShiftClock(" 18:30 ")).toBe("18:30");
    expect(parseShiftClock("23:00")).toBe("23:00");
    expect(parseShiftClock("07:00")).toBe("07:00");
    expect(parseShiftClock("07:00:00")).toBe("07:00");
    expect(parseShiftClock("23:30:45")).toBe("23:30");
    expect(() => parseShiftClock("9:00")).toThrow(ROSTER_ERRORS.INVALID_SHIFT_TIME);
    expect(() => parseShiftClock("24:00")).toThrow(ROSTER_ERRORS.INVALID_SHIFT_TIME);
    expect(() => parseShiftClock("07:00:60")).toThrow(ROSTER_ERRORS.INVALID_SHIFT_TIME);
  });

  it("allows overnight shift windows and rejects a zero-length window", () => {
    expect(() => assertShiftOrder("07:00", "15:00")).not.toThrow();
    expect(() => assertShiftOrder("23:00", "07:00")).not.toThrow();
    expect(() => assertShiftOrder("15:00", "15:00")).toThrow(
      ROSTER_ERRORS.SHIFT_END_BEFORE_START,
    );
  });

  it("treats a same-day shift as running from start up to but not including end", () => {
    expect(isShiftRunningAt("07:00", "15:00", "07:00")).toBe(true);
    expect(isShiftRunningAt("07:00", "15:00", "10:00")).toBe(true);
    expect(isShiftRunningAt("07:00", "15:00", "14:59")).toBe(true);
    expect(isShiftRunningAt("07:00", "15:00", "15:00")).toBe(false);
    expect(isShiftRunningAt("07:00", "15:00", "06:59")).toBe(false);
  });

  it("treats overnight Night as running from 23:00 through 06:59", () => {
    expect(isShiftRunningAt("23:00", "07:00", "23:00")).toBe(true);
    expect(isShiftRunningAt("23:00", "07:00", "00:00")).toBe(true);
    expect(isShiftRunningAt("23:00", "07:00", "06:59")).toBe(true);
    expect(isShiftRunningAt("23:00", "07:00", "07:00")).toBe(false);
    expect(isShiftRunningAt("23:00", "07:00", "22:59")).toBe(false);
  });

  it("pins an overnight live shift after midnight to the date it started", () => {
    const monday = parseDateKey("2026-08-24");
    const sunday = parseDateKey("2026-08-23");
    expect(liveShiftWorkDate(monday, "07:00", "15:00", "10:00")).toEqual(
      monday,
    );
    expect(liveShiftWorkDate(monday, "15:00", "23:00", "16:00")).toEqual(
      monday,
    );
    expect(liveShiftWorkDate(monday, "23:00", "07:00", "23:30")).toEqual(
      monday,
    );
    expect(liveShiftWorkDate(monday, "23:00", "07:00", "02:00")).toEqual(
      sunday,
    );
    expect(liveShiftWorkDate(monday, "07:00", "15:00", "16:00")).toBeNull();
  });

  it("can mark more than one overlapping extra shift as running", () => {
    expect(isShiftRunningAt("15:00", "23:00", "16:00")).toBe(true);
    expect(isShiftRunningAt("14:00", "18:00", "16:00")).toBe(true);
  });

  it("returns every overlapping Now shift, then Night next and Morning previous", () => {
    const overlapping = [
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "early-evening", startTime: "13:00", endTime: "21:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "late-evening", startTime: "17:00", endTime: "01:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const now = new Date("2026-08-31T12:00:00.000Z");
    const live = liveShiftWindows(overlapping, now);
    expect(live.current.map((window) => window.shiftId)).toEqual([
      "early-evening",
      "shift-evening",
      "late-evening",
    ]);
    expect(live.next).toEqual([
      {
        shiftId: "shift-night",
        workDate: new Date("2026-08-31T00:00:00.000Z"),
      },
    ]);
    expect(live.previous).toEqual([
      {
        shiftId: "shift-morning",
        workDate: new Date("2026-08-31T00:00:00.000Z"),
      },
    ]);
  });

  it("includes extra shifts that start before the next base handoff on Next", () => {
    const overlapping = [
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "early-evening", startTime: "13:00", endTime: "21:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "late-evening", startTime: "17:00", endTime: "01:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const live = liveShiftWindows(
      overlapping,
      new Date("2026-08-18T04:00:00.000Z"),
    );
    expect(live.current.map((window) => window.shiftId)).toEqual([
      "shift-morning",
    ]);
    expect(live.next.map((window) => window.shiftId)).toEqual([
      "early-evening",
      "shift-evening",
    ]);
    expect(live.previous.map((window) => window.shiftId)).toEqual([
      "shift-night",
    ]);
  });

  it("includes extra shifts that ended after the previous base handoff on Previous", () => {
    const overlapping = [
      { id: "dawn", startTime: "05:00", endTime: "09:00" },
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const live = liveShiftWindows(
      overlapping,
      new Date("2026-08-18T04:00:00.000Z"),
    );
    expect(live.current.map((window) => window.shiftId)).toEqual([
      "shift-morning",
    ]);
    expect(live.previous.map((window) => window.shiftId)).toEqual([
      "dawn",
      "shift-night",
    ]);
  });

  it("orders roster columns by start time, inserting extra shifts between base columns", () => {
    expect(
      sortShiftsByStartTime([
        { name: "Morning", startTime: "07:00" },
        { name: "Evening", startTime: "15:00" },
        { name: "Night", startTime: "23:00" },
        { name: "Early Evening", startTime: "13:00" },
      ]).map((shift) => shift.name),
    ).toEqual(["Morning", "Early Evening", "Evening", "Night"]);
    expect(
      sortShiftsByStartTime([
        { name: "Beta", startTime: "10:00" },
        { name: "Alpha", startTime: "10:00" },
        { name: "Morning", startTime: "07:00" },
      ]).map((shift) => shift.name),
    ).toEqual(["Morning", "Alpha", "Beta"]);
  });

  it("displays catalog times as 12-hour clocks", () => {
    expect(formatShiftClock("07:00")).toBe("7 am");
    expect(formatShiftClock("15:00")).toBe("3 pm");
    expect(formatShiftClock("23:00")).toBe("11 pm");
    expect(formatShiftRange("23:00", "07:00")).toBe("11 pm – 7 am");
    expect(formatWeekdayLabel("2026-08-17")).toBe("Mon");
    expect(formatMonthDay("2026-08-17")).toBe("17 Aug");
  });
});

describe("shift eligibility", () => {
  it("includes CS Executives and excludes Admins", () => {
    expect(isShiftEligibleRole("CS_EXECUTIVE")).toBe(true);
    expect(isShiftEligibleRole("ADMIN")).toBe(false);
  });

  it("treats only Morning, Evening, and Night as locked base shifts", () => {
    expect(isBaseShiftId("shift-morning")).toBe(true);
    expect(isBaseShiftId("shift-evening")).toBe(true);
    expect(isBaseShiftId("shift-night")).toBe(true);
    expect(isBaseShiftId("shift-split")).toBe(false);
  });

  it("keeps base shift colors stable when extra columns insert", () => {
    expect(shiftColumnTone("shift-morning")).toBe("morning");
    expect(shiftColumnTone("shift-evening")).toBe("evening");
    expect(shiftColumnTone("shift-night")).toBe("night");
    expect(shiftColumnTone("shift-split")).toBe("extra");
  });

  it("outlines assignment header shift tags in the roster column colors", () => {
    expect(shiftBadgeTone("shift-morning")).toContain("text-accent");
    expect(shiftBadgeTone("shift-evening")).toContain("text-cyan");
    expect(shiftBadgeTone("shift-night")).toContain("text-warning");
    expect(shiftBadgeTone("shift-split")).toContain("text-success");
  });
});
