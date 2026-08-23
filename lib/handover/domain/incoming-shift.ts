import { isShiftRunningAt } from "../../roster/domain/shift-clock";

type ShiftClock = {
  id: string;
  startTime: string;
  endTime: string;
};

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
  const current = shifts.find((shift) =>
    isShiftRunningAt(shift.startTime, shift.endTime, nowClockHhMm),
  );
  if (!current) return null;

  const boundaryMatch = shifts.find(
    (shift) => shift.id !== current.id && shift.startTime === current.endTime,
  );
  if (boundaryMatch) return boundaryMatch.id;

  const ordered = [...shifts].sort((left, right) =>
    left.startTime.localeCompare(right.startTime),
  );
  const currentIndex = ordered.findIndex((shift) => shift.id === current.id);
  return ordered[(currentIndex + 1) % ordered.length]?.id ?? null;
}
