import { describe, expect, it } from "vitest";

import { toLeaveBalanceBuckets, emptyLeaveUsage, addLeaveUsage, parseLeaveLimit } from "../../lib/leave/domain/balance";
import { LEAVE_ERRORS } from "../../lib/leave/domain/errors";
import {
  leaveDayCount,
  leaveDisplayId,
  leaveHistoryStatusLabel,
  matchesLeaveReviewFilter,
} from "../../lib/leave/domain/display";
import { fiscalYearContaining, countOverlappingDays } from "../../lib/leave/domain/fiscal-year";
import {
  HOLIDAY_ERRORS,
  hasPublicHolidayOnDate,
  holidaysByCalendarMonth,
  isCompanyHolidayDate,
  isHolidayPast,
  listHolidaysForYear,
  mergeYearHolidays,
  parseCompanyHolidayName,
} from "../../lib/leave/domain/holidays";

describe("leave display", () => {
  it("builds a stable LV- code and inclusive day counts", () => {
    expect(leaveDisplayId("clxyz889abc")).toBe("LV-9ABC");
    expect(leaveDayCount("2026-08-28", "2026-08-30")).toBe(3);
    expect(
      leaveDayCount("2026-08-18", "2026-08-20", new Set(["2026-08-19"])),
    ).toBe(2);
    expect(leaveHistoryStatusLabel("APPROVED")).toBe("Completed");
    expect(matchesLeaveReviewFilter("PENDING", "all")).toBe(true);
    expect(matchesLeaveReviewFilter("CANCELLED", "all")).toBe(false);
    expect(matchesLeaveReviewFilter("REJECTED", "rejected")).toBe(true);
  });
});

describe("leave fiscal year and holidays", () => {
  it("uses a July–June fiscal year in Asia/Dhaka calendar dates", () => {
    const fy = fiscalYearContaining(new Date(Date.UTC(2026, 7, 17)));
    expect(fy.label).toBe("FY 2026–27");
    expect(fy.start).toEqual(new Date(Date.UTC(2026, 6, 1)));
    expect(fy.end).toEqual(new Date(Date.UTC(2027, 5, 30)));
    expect(
      countOverlappingDays(
        new Date(Date.UTC(2026, 5, 28)),
        new Date(Date.UTC(2026, 6, 3)),
        fy.start,
        fy.end,
      ),
    ).toBe(3);
    expect(
      countOverlappingDays(
        new Date(Date.UTC(2026, 7, 18)),
        new Date(Date.UTC(2026, 7, 20)),
        fy.start,
        fy.end,
        new Set(["2026-08-19"]),
      ),
    ).toBe(2);
  });

  it("lists every holiday in the calendar year and marks past dates", () => {
    const year = listHolidaysForYear(2026);
    const columns = holidaysByCalendarMonth(year);
    expect(year.map((holiday) => holiday.date)).toContain("2026-02-21");
    expect(year.map((holiday) => holiday.date)).toContain("2026-12-16");
    expect(year.every((holiday) => holiday.date.startsWith("2026-"))).toBe(true);
    expect(columns).toHaveLength(12);
    expect(columns[1].map((holiday) => holiday.name)).toEqual([
      "International Mother Language Day",
    ]);
    expect(isHolidayPast("2026-02-21", "2026-08-17")).toBe(true);
    expect(isHolidayPast("2026-12-16", "2026-08-17")).toBe(false);
    expect(isHolidayPast("2026-08-17", "2026-08-17")).toBe(false);
  });

  it("merges company holidays into the year grid and validates create input", () => {
    const year = listHolidaysForYear(2026);
    const merged = mergeYearHolidays(year, [
      { date: "2026-08-20", name: "Office closed", kind: "CH" },
    ]);
    expect(hasPublicHolidayOnDate("2026-12-16")).toBe(true);
    expect(hasPublicHolidayOnDate("2026-08-20")).toBe(false);
    expect(isCompanyHolidayDate("2026-08-20", merged)).toBe(true);
    expect(isCompanyHolidayDate("2026-12-16", merged)).toBe(false);
    expect(holidaysByCalendarMonth(merged)[7].map((holiday) => holiday.kind)).toEqual(
      ["PH", "CH"],
    );
    expect(
      holidaysByCalendarMonth(merged)[7].find((holiday) => holiday.kind === "CH"),
    ).toMatchObject({ date: "2026-08-20", name: "Office closed" });
    expect(parseCompanyHolidayName("  Foundation Day  ")).toBe("Foundation Day");
    expect(() => parseCompanyHolidayName("   ")).toThrow(HOLIDAY_ERRORS.INVALID_NAME);
    expect(() => parseCompanyHolidayName("x".repeat(81))).toThrow(
      HOLIDAY_ERRORS.NAME_TOO_LONG,
    );
  });
});

describe("leave balances", () => {
  it("turns used days into remaining / entitlement buckets", () => {
    const usage = emptyLeaveUsage();
    addLeaveUsage(usage, "CASUAL", 4);
    addLeaveUsage(usage, "ANNUAL", 1);
    addLeaveUsage(usage, "UNPAID", 2);
    const [casual] = toLeaveBalanceBuckets(usage);
    expect(casual).toEqual({
      type: "CASUAL",
      entitlement: 5,
      used: 5,
      remaining: 0,
    });
    expect(toLeaveBalanceBuckets(usage).map((bucket) => bucket.type)).toEqual([
      "CASUAL",
      "SICK",
      "UNPAID",
      "EARLY",
    ]);
    expect(
      toLeaveBalanceBuckets(usage, {
        CASUAL: 10,
        SICK: 5,
        UNPAID: 5,
        EARLY: 5,
      }).find((bucket) => bucket.type === "CASUAL"),
    ).toEqual({
      type: "CASUAL",
      entitlement: 10,
      used: 5,
      remaining: 5,
    });
    expect(parseLeaveLimit("0")).toBe(0);
    expect(parseLeaveLimit("12")).toBe(12);
    expect(() => parseLeaveLimit("-1")).toThrow(LEAVE_ERRORS.INVALID_LIMIT);
    expect(() => parseLeaveLimit("367")).toThrow(LEAVE_ERRORS.INVALID_LIMIT);
  });
});
