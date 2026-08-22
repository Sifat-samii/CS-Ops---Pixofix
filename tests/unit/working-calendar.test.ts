import { describe, expect, it } from "vitest";

import { parseDateKey } from "../../lib/hr/calendar";
import {
  createWorkingCalendar,
  loadWorkingCalendar,
} from "../../lib/hr/working-calendar";

describe("working calendar", () => {
  it("does not close next-week Friday when Sunday is the weekly holiday", () => {
    const calendar = createWorkingCalendar();
    expect(calendar.isClosed("2026-08-28")).toBe(false);
    expect(
      calendar.closedDateKeys(
        parseDateKey("2026-08-24"),
        parseDateKey("2026-08-30"),
      ),
    ).toEqual(["2026-08-30"]);
  });

  it("keys a Dhaka-local DATE midnight as that Dhaka day, not the UTC calendar day", async () => {
    const calendar = await loadWorkingCalendar(
      {
        companyHoliday: {
          findMany: async () => [
            {
              date: new Date("2026-08-28T18:00:00.000Z"),
              name: "Saturday office closed",
            },
          ],
        },
        weeklyHolidayWorkingDay: {
          findMany: async () => [],
        },
      },
      parseDateKey("2026-08-24"),
      parseDateKey("2026-08-30"),
    );
    expect(calendar.isClosed("2026-08-28")).toBe(false);
    expect(calendar.isClosed("2026-08-29")).toBe(true);
    expect(calendar.companyHolidayName("2026-08-29")).toBe(
      "Saturday office closed",
    );
  });

  it("treats company holidays and active weekly holidays as Closed", () => {
    const calendar = createWorkingCalendar({
      companyHolidayDates: ["2026-08-19"],
      weeklyHolidayWorkingDates: [],
    });
    expect(calendar.isClosed("2026-08-19")).toBe(true);
    expect(calendar.isClosed("2026-08-23")).toBe(true);
    expect(calendar.isClosed("2026-08-21")).toBe(false);
    expect(
      calendar.closedDateKeys(
        parseDateKey("2026-08-17"),
        parseDateKey("2026-08-23"),
      ),
    ).toEqual(["2026-08-19", "2026-08-23"]);
    expect(
      calendar.workDateKeys(
        parseDateKey("2026-08-17"),
        parseDateKey("2026-08-23"),
      ),
    ).toEqual([
      "2026-08-17",
      "2026-08-18",
      "2026-08-20",
      "2026-08-21",
      "2026-08-22",
    ]);
  });

  it("treats a working Sunday as a work date unless it is also a company holiday", () => {
    const openSunday = createWorkingCalendar({
      weeklyHolidayWorkingDates: ["2026-08-23"],
    });
    expect(openSunday.isClosed("2026-08-23")).toBe(false);
    expect(
      openSunday.workDateKeys(
        parseDateKey("2026-08-17"),
        parseDateKey("2026-08-23"),
      ),
    ).toContain("2026-08-23");

    const companyOnSunday = createWorkingCalendar({
      companyHolidayDates: ["2026-08-23"],
      weeklyHolidayWorkingDates: ["2026-08-23"],
    });
    expect(companyOnSunday.isClosed("2026-08-23")).toBe(true);
  });

  it("loads company holidays and working Sundays from the store for a range", async () => {
    const calendar = await loadWorkingCalendar(
      {
        companyHoliday: {
          findMany: async () => [
            { date: parseDateKey("2026-08-19"), name: "Office closed" },
          ],
        },
        weeklyHolidayWorkingDay: {
          findMany: async () => [{ date: parseDateKey("2026-08-23") }],
        },
      },
      parseDateKey("2026-08-17"),
      parseDateKey("2026-08-23"),
    );
    expect(calendar.companyHolidayName("2026-08-19")).toBe("Office closed");
    expect(calendar.isClosed("2026-08-19")).toBe(true);
    expect(calendar.isClosed("2026-08-23")).toBe(false);
    expect([...calendar.weeklyHolidayWorkingDates]).toEqual(["2026-08-23"]);
  });
});
