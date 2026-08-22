import { eachDayInclusive, parseDateKey } from "../../hr/calendar";
import { createWorkingCalendar } from "../../hr/working-calendar";

export type FiscalYearBounds = {
  start: Date;
  end: Date;
  label: string;
};

export function fiscalYearContaining(date: Date): FiscalYearBounds {
  const year = date.getUTCFullYear();
  const fyStartYear = date.getUTCMonth() >= 6 ? year : year - 1;
  const start = parseDateKey(`${fyStartYear}-07-01`);
  const end = parseDateKey(`${fyStartYear + 1}-06-30`);
  return {
    start,
    end,
    label: `FY ${fyStartYear}–${String(fyStartYear + 1).slice(-2)}`,
  };
}

export function countOverlappingDays(
  start: Date,
  end: Date,
  rangeStart: Date,
  rangeEnd: Date,
  skipDates: ReadonlySet<string> = new Set(),
  workingWeeklyDates: ReadonlySet<string> = new Set(),
): number {
  const from = start.getTime() > rangeStart.getTime() ? start : rangeStart;
  const to = end.getTime() < rangeEnd.getTime() ? end : rangeEnd;
  if (to.getTime() < from.getTime()) {
    return 0;
  }
  const calendar = createWorkingCalendar({
    companyHolidayDates: skipDates,
    weeklyHolidayWorkingDates: workingWeeklyDates,
  });
  return eachDayInclusive(new Date(from), new Date(to)).filter(
    (day) => !calendar.isClosed(day),
  ).length;
}
