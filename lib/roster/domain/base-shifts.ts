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
