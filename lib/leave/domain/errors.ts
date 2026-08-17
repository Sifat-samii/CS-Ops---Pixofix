export const LEAVE_ERRORS = {
  NOT_FOUND: "This leave request could not be found.",
  INVALID_TYPE: "Choose a leave type.",
  INVALID_REASON: "Enter a reason.",
  INVALID_RANGE: "Leave must end on or after the start date.",
  OVERLAP: "That range overlaps another pending or approved request.",
  NOT_PENDING: "Only a pending request can be reviewed or cancelled.",
  NOT_OWNER: "You can only request or cancel your own leave.",
  ADMIN_CANNOT_REQUEST: "Admins review leave. They cannot request it.",
  NOT_ADMIN: "Only an Admin can edit leave limits.",
  NOT_EXECUTIVE_TARGET: "Leave limits can only be set for CS executives.",
  INVALID_LIMIT: "Enter a whole number of days from 0 to 366.",
} as const;

export const LEAVE_TYPES = ["ANNUAL", "SICK", "CASUAL", "UNPAID", "EARLY"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_REQUEST_TYPES = ["CASUAL", "SICK", "UNPAID", "EARLY"] as const;
export type LeaveRequestType = (typeof LEAVE_REQUEST_TYPES)[number];

export const LEAVE_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type LeaveRequestStatus = (typeof LEAVE_STATUSES)[number];

export function isLeaveType(value: string): value is LeaveType {
  return (LEAVE_TYPES as readonly string[]).includes(value);
}

export function isLeaveRequestType(value: string): value is LeaveRequestType {
  return (LEAVE_REQUEST_TYPES as readonly string[]).includes(value);
}
