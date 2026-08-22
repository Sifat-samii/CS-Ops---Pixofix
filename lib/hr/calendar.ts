export const ROSTER_TIME_ZONE = "Asia/Dhaka";
export const WEEKLY_HOLIDAY_WEEKDAY = 0;
export const WEEKLY_HOLIDAY_WEEKDAY_LABEL = "Sunday";

export type WeekBounds = {
  weekStart: Date;
  weekEnd: Date;
};

export function calendarDateInTimeZone(
  now: Date,
  timeZone = ROSTER_TIME_ZONE,
): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day));
}

export function clockTimeInTimeZone(
  now: Date,
  timeZone = ROSTER_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days),
  );
}

export function dateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function storedDateKey(date: Date): string {
  return dateKey(calendarDateInTimeZone(date));
}

export function parseDateKey(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new Error("Enter a valid date.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Enter a valid date.");
  }
  return date;
}

export function weekBoundsContaining(date: Date): WeekBounds {
  const weekday = date.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const weekStart = addUtcDays(date, mondayOffset);
  return { weekStart, weekEnd: addUtcDays(weekStart, 6) };
}

export type IsoWeek = {
  isoWeekYear: number;
  isoWeek: number;
};

export function isoWeekFromDate(date: Date): IsoWeek {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const isoWeekYear = target.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoWeekYear, 0, 4));
  const firstDayNr = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNr + 3);
  const isoWeek =
    1 +
    Math.round((target.getTime() - firstThursday.getTime()) / 604_800_000);
  return { isoWeekYear, isoWeek };
}

export function nextWeekBounds(current: WeekBounds): WeekBounds {
  return {
    weekStart: addUtcDays(current.weekStart, 7),
    weekEnd: addUtcDays(current.weekEnd, 7),
  };
}

export function eachDayOfWeek(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addUtcDays(weekStart, index));
}

export function isDateInRange(date: Date, start: Date, end: Date): boolean {
  return date.getTime() >= start.getTime() && date.getTime() <= end.getTime();
}

export function isWeeklyHolidayWeekday(date: Date): boolean {
  return date.getUTCDay() === WEEKLY_HOLIDAY_WEEKDAY;
}

export function isWeeklyHolidayDate(
  date: Date,
  workingDates: ReadonlySet<string> = new Set(),
): boolean {
  return isWeeklyHolidayWeekday(date) && !workingDates.has(dateKey(date));
}

export function weeklyHolidayDateKeysInRange(
  start: Date,
  end: Date,
  workingDates: ReadonlySet<string> = new Set(),
): string[] {
  return eachDayInclusive(start, end)
    .filter((day) => isWeeklyHolidayDate(day, workingDates))
    .map(dateKey);
}

export function eachDayInclusive(start: Date, end: Date): Date[] {
  if (end.getTime() < start.getTime()) {
    return [];
  }
  const days: Date[] = [];
  for (
    let cursor = start;
    cursor.getTime() <= end.getTime();
    cursor = addUtcDays(cursor, 1)
  ) {
    days.push(cursor);
  }
  return days;
}
