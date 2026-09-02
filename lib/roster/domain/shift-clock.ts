import {
  addUtcDays,
  calendarDateInTimeZone,
  clockTimeInTimeZone,
} from "../../hr/calendar";
import { ROSTER_ERRORS } from "./errors";

export type ShiftClock = {
  id: string;
  startTime: string;
  endTime: string;
};

export type LiveShiftWindow = {
  shiftId: string;
  workDate: Date;
};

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

function sortByStartTime<T extends { startTime: string }>(shifts: T[]): T[] {
  return [...shifts].sort((left, right) =>
    clockSortKey(left.startTime).localeCompare(clockSortKey(right.startTime)),
  );
}

export function runningShiftsAt<T extends ShiftClock>(
  shifts: readonly T[],
  clock: string,
): T[] {
  return sortByStartTime(
    shifts.filter((shift) =>
      isShiftRunningAt(shift.startTime, shift.endTime, clock),
    ),
  );
}

/** Next = non-running shifts that start at or after now and at or before the earliest current-end that has a successor. */
export function nextShiftIds(
  shifts: readonly ShiftClock[],
  clock: string,
): string[] {
  const running = runningShiftsAt(shifts, clock);
  if (running.length === 0) {
    return [];
  }
  const runningIds = new Set(running.map((shift) => shift.id));
  const rest = uniqueShifts(
    shifts.filter((shift) => !runningIds.has(shift.id)),
  );
  if (rest.length === 0) {
    return [];
  }
  const restStartTimes = new Set(rest.map((shift) => shift.startTime));
  const handoffTimes = uniqueClocks(
    running
      .map((shift) => shift.endTime)
      .filter((endTime) => restStartTimes.has(endTime)),
  );
  if (handoffTimes.length > 0) {
    const horizon = earliestClock(handoffTimes);
    return sortByStartTime(
      rest.filter((shift) =>
        clockInInclusiveRange(shift.startTime, clock, horizon),
      ),
    ).map((shift) => shift.id);
  }
  const laterToday = rest.filter((shift) => shift.startTime >= clock);
  const candidates = laterToday.length > 0 ? laterToday : rest;
  const soonest = candidates.reduce((min, shift) =>
    clockSortKey(shift.startTime) < clockSortKey(min.startTime) ? shift : min,
  );
  return uniqueShifts(
    candidates.filter((shift) => shift.startTime === soonest.startTime),
  ).map((shift) => shift.id);
}

export function previousShiftIds(
  shifts: readonly ShiftClock[],
  clock: string,
): string[] {
  const running = runningShiftsAt(shifts, clock);
  if (running.length === 0) {
    return [];
  }
  const runningIds = new Set(running.map((shift) => shift.id));
  const rest = uniqueShifts(
    shifts.filter((shift) => !runningIds.has(shift.id)),
  );
  if (rest.length === 0) {
    return [];
  }
  const restEndTimes = new Set(rest.map((shift) => shift.endTime));
  const handoffTimes = uniqueClocks(
    running
      .map((shift) => shift.startTime)
      .filter((startTime) => restEndTimes.has(startTime)),
  );
  if (handoffTimes.length > 0) {
    const horizon = latestClock(handoffTimes);
    return sortByStartTime(
      rest.filter((shift) =>
        clockInInclusiveRange(shift.endTime, horizon, clock),
      ),
    ).map((shift) => shift.id);
  }
  const endedToday = rest.filter((shift) => shift.endTime <= clock);
  const candidates = endedToday.length > 0 ? endedToday : rest;
  const latest = candidates.reduce((max, shift) =>
    clockSortKey(shift.endTime) > clockSortKey(max.endTime) ? shift : max,
  );
  return uniqueShifts(
    candidates.filter((shift) => shift.endTime === latest.endTime),
  ).map((shift) => shift.id);
}

export function liveShiftWindows(
  shifts: readonly ShiftClock[],
  now: Date,
): {
  current: LiveShiftWindow[];
  next: LiveShiftWindow[];
  previous: LiveShiftWindow[];
} {
  const clock = clockTimeInTimeZone(now);
  const today = calendarDateInTimeZone(now);
  const byId = new Map(shifts.map((shift) => [shift.id, shift]));
  return {
    current: runningShiftsAt(shifts, clock).flatMap((shift) => {
      const workDate = liveShiftWorkDate(
        today,
        shift.startTime,
        shift.endTime,
        clock,
      );
      return workDate ? [{ shiftId: shift.id, workDate }] : [];
    }),
    next: windowsForIds(byId, nextShiftIds(shifts, clock), (shift) =>
      nextShiftWorkDate(today, clock, shift),
    ),
    previous: windowsForIds(byId, previousShiftIds(shifts, clock), (shift) =>
      previousShiftWorkDate(today, clock, shift),
    ),
  };
}

function windowsForIds(
  byId: Map<string, ShiftClock>,
  ids: string[],
  workDateFor: (shift: ShiftClock) => Date,
): LiveShiftWindow[] {
  return ids.flatMap((id) => {
    const shift = byId.get(id);
    return shift ? [{ shiftId: id, workDate: workDateFor(shift) }] : [];
  });
}

function nextShiftWorkDate(
  today: Date,
  clock: string,
  shift: ShiftClock,
): Date {
  if (shift.startTime >= clock) {
    return today;
  }
  return addUtcDays(today, 1);
}

function previousShiftWorkDate(
  today: Date,
  clock: string,
  shift: ShiftClock,
): Date {
  if (shift.startTime > shift.endTime) {
    return addUtcDays(today, -1);
  }
  if (shift.endTime <= clock) {
    return today;
  }
  return addUtcDays(today, -1);
}

function uniqueShifts<T extends { id: string }>(shifts: readonly T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const shift of shifts) {
    if (seen.has(shift.id)) {
      continue;
    }
    seen.add(shift.id);
    unique.push(shift);
  }
  return unique;
}

function uniqueClocks(times: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const time of times) {
    const key = clockSortKey(time);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(time);
  }
  return unique;
}

function earliestClock(times: readonly string[]): string {
  return times.reduce((min, time) =>
    clockSortKey(time) < clockSortKey(min) ? time : min,
  );
}

function latestClock(times: readonly string[]): string {
  return times.reduce((max, time) =>
    clockSortKey(time) > clockSortKey(max) ? time : max,
  );
}

function clockInInclusiveRange(value: string, from: string, to: string): boolean {
  const clock = clockSortKey(value);
  const start = clockSortKey(from);
  const end = clockSortKey(to);
  if (start <= end) {
    return clock >= start && clock <= end;
  }
  return clock >= start || clock <= end;
}
