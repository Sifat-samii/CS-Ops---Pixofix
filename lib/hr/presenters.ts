import { isoWeekFromDate, parseDateKey } from "./calendar";
import { LEAVE_REQUEST_TYPES, type LeaveType } from "../leave/domain/errors";
import type { AttendanceStatus } from "../attendance/domain/status";

export function formatCalendarDay(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(parseDateKey(value));
}

export function formatWeekdayLabel(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  }).format(parseDateKey(value));
}

export function formatMonthDay(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(parseDateKey(value));
}

export function formatWeekRange(start: string, end: string): string {
  return `${formatCalendarDay(start)} – ${formatCalendarDay(end)}`;
}

export function resolveRosterWeekNumber(input: {
  weekStart: string;
  isoWeek?: number | null;
}): number {
  if (typeof input.isoWeek === "number" && Number.isFinite(input.isoWeek)) {
    return input.isoWeek;
  }
  return isoWeekFromDate(parseDateKey(input.weekStart)).isoWeek;
}

export function formatWeekNumber(input: {
  weekStart: string;
  isoWeek?: number | null;
}): string {
  return `Week ${resolveRosterWeekNumber(input)}`;
}

export function formatRosterWeekHeading(input: {
  weekStart: string;
  weekEnd: string;
  isoWeek?: number | null;
  isoWeekYear?: number | null;
}): string {
  return `${formatWeekNumber(input)} · ${formatWeekRange(input.weekStart, input.weekEnd)}`;
}

export function formatShiftClock(value: string): string {
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const suffix = hour >= 12 ? "pm" : "am";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  if (minute === 0) {
    return `${hour12} ${suffix}`;
  }
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatShiftRange(startTime: string, endTime: string): string {
  return `${formatShiftClock(startTime)} – ${formatShiftClock(endTime)}`;
}

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  ANNUAL: "Casual Leave",
  SICK: "Sick Leave",
  CASUAL: "Casual Leave",
  UNPAID: "Unpaid Leave",
  EARLY: "Early Leave",
};

export const LEAVE_TYPE_OPTIONS = LEAVE_REQUEST_TYPES.map((value) => ({
  value,
  label: LEAVE_TYPE_LABELS[value],
}));

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LEAVE: "On leave",
};
