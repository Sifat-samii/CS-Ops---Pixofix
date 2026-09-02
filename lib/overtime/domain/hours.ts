import { OVERTIME_ERRORS } from "./errors";

export const OVERTIME_MIN_MINUTES = 30;
export const OVERTIME_MAX_MINUTES = 720;
export const OVERTIME_STEP_MINUTES = 30;
export const OVERTIME_NOTE_MAX = 200;

export function elapsedToExtraMinutes(elapsedMs: number): number {
  const minutes = Math.max(0, Math.floor(elapsedMs / 60_000));
  const stepped = Math.floor(minutes / OVERTIME_STEP_MINUTES) * OVERTIME_STEP_MINUTES;
  return Math.min(
    OVERTIME_MAX_MINUTES,
    Math.max(OVERTIME_MIN_MINUTES, stepped || OVERTIME_MIN_MINUTES),
  );
}

export function hoursToExtraMinutes(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error(OVERTIME_ERRORS.INVALID_HOURS);
  }
  const minutes = Math.round(hours * 60);
  if (
    minutes < OVERTIME_MIN_MINUTES ||
    minutes > OVERTIME_MAX_MINUTES ||
    minutes % OVERTIME_STEP_MINUTES !== 0 ||
    Math.abs(hours * 60 - minutes) > 1e-9
  ) {
    throw new Error(OVERTIME_ERRORS.INVALID_HOURS);
  }
  return minutes;
}

export function formatOvertimeHours(extraMinutes: number): string {
  const hours = extraMinutes / 60;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

export function parseOvertimeNote(value: string | undefined): string | null {
  const note = value?.trim() ?? "";
  if (note.length > OVERTIME_NOTE_MAX) {
    throw new Error(OVERTIME_ERRORS.INVALID_NOTE);
  }
  return note === "" ? null : note;
}

export function overtimePersonDayKey(userId: string, workDate: string): string {
  return `${userId}:${workDate}`;
}

export function overtimePersonShiftKey(
  userId: string,
  workDate: string,
  shiftId: string,
): string {
  return `${userId}:${workDate}:${shiftId}`;
}

export type OvertimePersonDayHours = {
  userId: string;
  workDate: string;
  shiftId: string;
  extraMinutes: number;
};

export function sumOvertimeMinutesByPersonDay(
  rows: OvertimePersonDayHours[],
): OvertimePersonDayHours[] {
  const totals = new Map<string, OvertimePersonDayHours>();
  for (const row of rows) {
    const key = overtimePersonShiftKey(row.userId, row.workDate, row.shiftId);
    const current = totals.get(key);
    if (current) {
      current.extraMinutes += row.extraMinutes;
    } else {
      totals.set(key, { ...row });
    }
  }
  return [...totals.values()];
}
