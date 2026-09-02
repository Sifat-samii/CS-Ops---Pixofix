import {
  nextShiftIds,
  previousShiftIds,
  type ShiftClock,
} from "../../roster/domain/shift-clock";

export function nextShiftAfter(
  shift: ShiftClock,
): "morning" | "evening" | "night" {
  if (shift.endTime === "15:00") return "evening";
  if (shift.endTime === "23:00") return "night";
  if (shift.endTime === "07:00") return "morning";
  throw new Error(`No base incoming shift starts at ${shift.endTime}.`);
}

export function incomingShiftId(
  shifts: ShiftClock[],
  nowClockHhMm: string,
): string | null {
  return nextShiftIds(shifts, nowClockHhMm)[0] ?? null;
}

export function previousShiftId(
  shifts: ShiftClock[],
  nowClockHhMm: string,
): string | null {
  return previousShiftIds(shifts, nowClockHhMm)[0] ?? null;
}
