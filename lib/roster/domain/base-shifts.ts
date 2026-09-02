export const BASE_SHIFTS = [
  {
    id: "shift-morning",
    name: "Morning",
    startTime: "07:00",
    endTime: "15:00",
    sortOrder: 1,
  },
  {
    id: "shift-evening",
    name: "Evening",
    startTime: "15:00",
    endTime: "23:00",
    sortOrder: 2,
  },
  {
    id: "shift-night",
    name: "Night",
    startTime: "23:00",
    endTime: "07:00",
    sortOrder: 3,
  },
] as const;

const BASE_SHIFT_IDS = new Set<string>(BASE_SHIFTS.map((shift) => shift.id));

export function isBaseShiftId(shiftId: string): boolean {
  return BASE_SHIFT_IDS.has(shiftId);
}

export type ShiftColumnTone = "morning" | "evening" | "night" | "extra";

export function shiftColumnTone(shiftId: string): ShiftColumnTone {
  if (shiftId === "shift-morning") {
    return "morning";
  }
  if (shiftId === "shift-evening") {
    return "evening";
  }
  if (shiftId === "shift-night") {
    return "night";
  }
  return "extra";
}

const SHIFT_BADGE_TONES: Record<ShiftColumnTone, string> = {
  morning: "border border-accent/70 bg-accent/10 text-accent",
  evening: "border border-cyan/70 bg-cyan/10 text-cyan",
  night: "border border-warning/70 bg-warning/10 text-warning",
  extra: "border border-success/70 bg-success/10 text-success",
};

export function shiftBadgeTone(shiftId: string): string {
  return SHIFT_BADGE_TONES[shiftColumnTone(shiftId)];
}
