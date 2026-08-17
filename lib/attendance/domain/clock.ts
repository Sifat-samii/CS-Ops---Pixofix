import { addUtcDays, ROSTER_TIME_ZONE } from "../../hr/calendar";

export const CLOCK_GRACE_MINUTES = 15;

const GRACE_MS = CLOCK_GRACE_MINUTES * 60_000;

export type ShiftWindow = {
  start: Date;
  end: Date;
  presentOpensAt: Date;
};

export function shiftWindow(
  workDate: Date,
  startTime: string,
  endTime: string,
  timeZone = ROSTER_TIME_ZONE,
): ShiftWindow {
  const overnight = startTime > endTime;
  const start = instantInTimeZone(workDate, startTime, timeZone);
  const end = instantInTimeZone(
    overnight ? addUtcDays(workDate, 1) : workDate,
    endTime,
    timeZone,
  );
  return {
    start,
    end,
    presentOpensAt: new Date(start.getTime() - GRACE_MS),
  };
}

export function isLate(clockInAt: Date, window: ShiftWindow): boolean {
  return clockInAt.getTime() > window.start.getTime() + GRACE_MS;
}

export function lateDurationMinutes(
  clockInAt: Date,
  window: ShiftWindow,
): number {
  return minutesBetween(window.start, clockInAt);
}

export function isLeftEarly(signOffAt: Date, window: ShiftWindow): boolean {
  return signOffAt.getTime() < window.end.getTime() - GRACE_MS;
}

export function leftEarlyDurationMinutes(
  signOffAt: Date,
  window: ShiftWindow,
): number {
  return minutesBetween(signOffAt, window.end);
}

export function isWithinPresentWindow(now: Date, window: ShiftWindow): boolean {
  return (
    now.getTime() >= window.presentOpensAt.getTime() &&
    now.getTime() <= window.end.getTime()
  );
}

export function workingMinutes(clockInAt: Date, signOffAt: Date): number {
  return minutesBetween(clockInAt, signOffAt);
}

export function formatDurationMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

export function attendanceTags(input: {
  clockInAt: Date | null;
  signOffAt: Date | null;
  hasApprovedLeave: boolean;
  window: ShiftWindow;
}): string[] {
  const tags: string[] = [];
  if (input.clockInAt && isLate(input.clockInAt, input.window)) {
    tags.push(
      `Late ${formatDurationMinutes(lateDurationMinutes(input.clockInAt, input.window))}`,
    );
  }
  if (input.signOffAt && isLeftEarly(input.signOffAt, input.window)) {
    tags.push(
      `Left early ${formatDurationMinutes(leftEarlyDurationMinutes(input.signOffAt, input.window))}`,
    );
  }
  if (input.hasApprovedLeave) {
    tags.push("On leave");
  }
  return tags;
}

function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60_000);
}

function instantInTimeZone(
  workDate: Date,
  hhmm: string,
  timeZone: string,
): Date {
  const [hourText, minuteText] = hhmm.split(":");
  const hours = Number(hourText);
  const minutes = Number(minuteText);
  const asUtc = Date.UTC(
    workDate.getUTCFullYear(),
    workDate.getUTCMonth(),
    workDate.getUTCDate(),
    hours,
    minutes,
    0,
  );
  const offsetMinutes = timeZoneOffsetMinutes(new Date(asUtc), timeZone);
  return new Date(asUtc - offsetMinutes * 60_000);
}

function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const asLocal = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );
  return (asLocal - instant.getTime()) / 60_000;
}

export function formatClockTime(
  value: Date,
  timeZone = ROSTER_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}