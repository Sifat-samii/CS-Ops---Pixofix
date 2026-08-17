export const ROSTER_TIME_ZONE = "Asia/Dhaka";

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
