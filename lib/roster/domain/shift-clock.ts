import { addUtcDays } from "../../hr/calendar";
import { ROSTER_ERRORS } from "./errors";

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export function parseShiftClock(value: string): string {
  const trimmed = value.trim();
  const match = CLOCK.exec(trimmed);
  if (!match) {
    throw new Error(ROSTER_ERRORS.INVALID_SHIFT_TIME);
  }
  return `${match[1]}:${match[2]}`;
}

export function assertShiftOrder(startTime: string, endTime: string): void {
  if (startTime === endTime) {
    throw new Error(ROSTER_ERRORS.SHIFT_END_BEFORE_START);
  }
}

export function isShiftRunningAt(
  startTime: string,
  endTime: string,
  clock: string,
): boolean {
  const overnight = startTime > endTime;
  if (overnight) {
    return clock >= startTime || clock < endTime;
  }
  return clock >= startTime && clock < endTime;
}

export function liveShiftWorkDate(
  today: Date,
  startTime: string,
  endTime: string,
  clock: string,
): Date | null {
  if (!isShiftRunningAt(startTime, endTime, clock)) {
    return null;
  }
  if (startTime > endTime && clock < endTime) {
    return addUtcDays(today, -1);
  }
  return today;
}

function clockSortKey(value: string): string {
  const match = /^(\d{2}):(\d{2})/.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : value.trim();
}

export function sortShiftsByStartTime<T extends { name: string; startTime: string }>(
  shifts: T[],
): T[] {
  return [...shifts].sort((left, right) => {
    const byStart = clockSortKey(left.startTime).localeCompare(
      clockSortKey(right.startTime),
    );
    if (byStart !== 0) {
      return byStart;
    }
    return left.name.localeCompare(right.name);
  });
}
