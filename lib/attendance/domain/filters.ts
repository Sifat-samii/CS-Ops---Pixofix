import type { AttendanceStatus } from "./status";

export const ATTENDANCE_RANGE_MAX_DAYS = 31;

export type AttendanceCounts = {
  present: number;
  absent: number;
  leave: number;
};

export function matchesAttendanceSearch(
  name: string,
  employeeId: string,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") {
    return true;
  }
  return (
    name.toLowerCase().includes(needle) ||
    employeeId.toLowerCase().includes(needle)
  );
}

export function summarizeAttendance(
  statuses: readonly AttendanceStatus[],
): AttendanceCounts {
  const counts: AttendanceCounts = {
    present: 0,
    absent: 0,
    leave: 0,
  };
  for (const status of statuses) {
    if (status === "PRESENT") counts.present += 1;
    if (status === "ABSENT") counts.absent += 1;
    if (status === "LEAVE") counts.leave += 1;
  }
  return counts;
}

export function matchesShiftFilter(
  shiftId: string | null,
  filter: string,
): boolean {
  if (filter === "" || filter === "all") {
    return true;
  }
  return shiftId === filter;
}
