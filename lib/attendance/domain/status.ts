export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LEAVE"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_SOURCES = ["AUTO", "ADMIN"] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

export function suggestAttendanceStatus(options: {
  hasApprovedLeave: boolean;
  isRostered: boolean;
}): AttendanceStatus | null {
  if (options.hasApprovedLeave) {
    return "LEAVE";
  }
  if (options.isRostered) {
    return "ABSENT";
  }
  return null;
}

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}
