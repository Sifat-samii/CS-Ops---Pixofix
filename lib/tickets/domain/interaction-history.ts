import { visibleEmailBody } from "./email-body";

const OFFICE_TIME_ZONE = "Asia/Dhaka";
const PREVIEW_MAX_LENGTH = 180;

export function interactionHistoryTime(
  createdAt: Date,
  now: Date = new Date(),
  timeZone: string = OFFICE_TIME_ZONE,
): string {
  const createdDay = calendarDay(createdAt, timeZone);
  const nowDay = calendarDay(now, timeZone);
  const time = clockTime(createdAt, timeZone);

  if (createdDay === nowDay) {
    return time;
  }
  if (createdDay === shiftCalendarDay(nowDay, -1)) {
    return `Yesterday ${time}`;
  }

  const created = displayParts(createdAt, timeZone);
  const nowYear = nowDay.slice(0, 4);
  if (created.year === nowYear) {
    return `${created.day} ${created.month} ${time}`;
  }
  return `${created.day} ${created.month} ${created.year}`;
}

export function interactionHistoryPreview(
  textBody: string,
  maxLength: number = PREVIEW_MAX_LENGTH,
): string {
  const visible = visibleEmailBody(textBody, "INBOUND")
    .replaceAll(/\s+/g, " ")
    .trim();
  if (visible.length === 0) {
    return "";
  }
  if (visible.length <= maxLength) {
    return visible;
  }
  return `${visible.slice(0, maxLength).trimEnd()}…`;
}

function calendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function shiftCalendarDay(ymd: string, days: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + days));
  return shifted.toISOString().slice(0, 10);
}

function clockTime(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function displayParts(
  date: Date,
  timeZone: string,
): { day: string; month: string; year: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    day: value("day"),
    month: value("month"),
    year: value("year"),
  };
}
