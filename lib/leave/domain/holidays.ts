import {
  calendarDateInTimeZone,
  dateKey,
  isWeeklyHolidayDate,
  parseDateKey,
  weeklyHolidayDateKeysInRange,
} from "../../hr/calendar";

export type HolidayKind = "PH" | "Opt" | "CH" | "WH";

export type PublicHoliday = {
  date: string;
  name: string;
  kind: HolidayKind;
};

export const COMPANY_HOLIDAY_NAME_MAX = 80;
export const WEEKLY_HOLIDAY_NAME = "Weekly holiday";

export const HOLIDAY_ERRORS = {
  INVALID_NAME: "Enter a holiday name.",
  NAME_TOO_LONG: "Holiday name must be 80 characters or fewer.",
  DUPLICATE_DATE: "A company holiday already exists on that date.",
  PUBLIC_HOLIDAY: "That date is already a public holiday.",
  WEEKLY_HOLIDAY: "That date is already a weekly holiday.",
  ROSTERED: "Unassign rostered people before creating a holiday on that date.",
  NOT_FOUND: "That company holiday could not be found.",
  NOT_ADMIN: "Only an Admin can manage a company holiday.",
} as const;

export const CALENDAR_MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const BANGLADESH_HOLIDAYS: readonly PublicHoliday[] = [
  { date: "2026-02-21", name: "International Mother Language Day", kind: "PH" },
  { date: "2026-03-17", name: "Birthday of Bangabandhu", kind: "PH" },
  { date: "2026-03-26", name: "Independence Day", kind: "PH" },
  { date: "2026-04-14", name: "Pohela Boishakh", kind: "PH" },
  { date: "2026-05-01", name: "May Day", kind: "PH" },
  { date: "2026-08-15", name: "National Mourning Day", kind: "PH" },
  { date: "2026-12-16", name: "Victory Day", kind: "PH" },
  { date: "2026-12-25", name: "Christmas Day", kind: "PH" },
  { date: "2027-02-21", name: "International Mother Language Day", kind: "PH" },
  { date: "2027-03-17", name: "Birthday of Bangabandhu", kind: "PH" },
  { date: "2027-03-26", name: "Independence Day", kind: "PH" },
  { date: "2027-04-14", name: "Pohela Boishakh", kind: "PH" },
  { date: "2027-05-01", name: "May Day", kind: "PH" },
  { date: "2027-08-15", name: "National Mourning Day", kind: "PH" },
  { date: "2027-12-16", name: "Victory Day", kind: "PH" },
  { date: "2027-12-25", name: "Christmas Day", kind: "PH" },
];

export function listHolidaysForYear(
  year: number,
  holidays: readonly PublicHoliday[] = BANGLADESH_HOLIDAYS,
): PublicHoliday[] {
  const prefix = `${year}-`;
  return holidays
    .filter((holiday) => holiday.date.startsWith(prefix))
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function isWeeklyHolidayDateKey(
  date: string,
  workingDates: ReadonlySet<string> = new Set(),
): boolean {
  return isWeeklyHolidayDate(parseDateKey(date), workingDates);
}

export function listWeeklyHolidaysForYear(year: number): PublicHoliday[] {
  return weeklyHolidayDateKeysInRange(
    parseDateKey(`${year}-01-01`),
    parseDateKey(`${year}-12-31`),
  ).map((date) => ({
    date,
    name: WEEKLY_HOLIDAY_NAME,
    kind: "WH",
  }));
}

export function parseCompanyHolidayName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "") {
    throw new Error(HOLIDAY_ERRORS.INVALID_NAME);
  }
  if (trimmed.length > COMPANY_HOLIDAY_NAME_MAX) {
    throw new Error(HOLIDAY_ERRORS.NAME_TOO_LONG);
  }
  return trimmed;
}

export function hasPublicHolidayOnDate(
  date: string,
  holidays: readonly PublicHoliday[] = BANGLADESH_HOLIDAYS,
): boolean {
  return holidays.some((holiday) => holiday.date === date);
}

export function mergeYearHolidays(
  catalog: readonly PublicHoliday[],
  company: readonly PublicHoliday[],
): PublicHoliday[] {
  return [...catalog, ...company].sort((left, right) => {
    const byDate = left.date.localeCompare(right.date);
    if (byDate !== 0) {
      return byDate;
    }
    return left.kind.localeCompare(right.kind);
  });
}

export function isCompanyHolidayDate(
  date: string,
  holidays: readonly PublicHoliday[],
): boolean {
  return holidays.some((holiday) => holiday.kind === "CH" && holiday.date === date);
}

export function companyHolidayDateSet(
  holidays: readonly PublicHoliday[],
): Set<string> {
  return new Set(
    holidays.filter((holiday) => holiday.kind === "CH").map((holiday) => holiday.date),
  );
}

export function holidaysByCalendarMonth(
  holidays: readonly PublicHoliday[],
): PublicHoliday[][] {
  const columns: PublicHoliday[][] = Array.from({ length: 12 }, () => []);
  for (const holiday of holidays) {
    const month = Number(holiday.date.slice(5, 7));
    if (month >= 1 && month <= 12) {
      columns[month - 1].push(holiday);
    }
  }
  return columns;
}

export function isHolidayPast(date: string, today: string): boolean {
  return date < today;
}

export function isCalendarMonthPast(monthIndex: number, today: string): boolean {
  const currentMonthIndex = Number(today.slice(5, 7)) - 1;
  return monthIndex < currentMonthIndex;
}

export function calendarYearInTimeZone(now = new Date()): number {
  return calendarDateInTimeZone(now).getUTCFullYear();
}

export function holidayDayNumber(date: string): string {
  return String(parseDateKey(date).getUTCDate());
}

export function todayDateKey(now = new Date()): string {
  return dateKey(calendarDateInTimeZone(now));
}
