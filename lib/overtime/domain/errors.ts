export const OVERTIME_ERRORS = {
  NOT_ADMIN: "Only an Admin can assign or review overtime.",
  PERSON_NOT_FOUND: "That person could not be given overtime.",
  NOT_EXECUTIVE_TARGET: "Overtime can only be assigned to active CS executives.",
  NOT_ROSTERED_THIS_WEEK:
    "Select a shift this executive is assigned this week.",
  INVALID_DATE: "Enter a valid date.",
  SHIFT_ENDED: "That shift has already ended. Assign overtime on a shift that is still to come or running.",
  INVALID_HOURS: "Enter extra hours from 0.5 to 12 in 0.5 steps.",
  INVALID_NOTE: "Note must be 200 characters or fewer.",
  DUPLICATE_ASSIGNED: "Assigned overtime already exists for that person on that date.",
  NOT_FOUND: "That overtime record could not be found.",
  NOT_PENDING_AUTO: "Only pending auto overtime can be approved or rejected.",
} as const;

export const OVERTIME_SOURCES = ["ASSIGNED", "AUTO"] as const;
export type OvertimeSource = (typeof OVERTIME_SOURCES)[number];

export const OVERTIME_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type OvertimeStatus = (typeof OVERTIME_STATUSES)[number];

export function isOvertimeReviewDecision(
  value: string,
): value is "APPROVED" | "REJECTED" {
  return value === "APPROVED" || value === "REJECTED";
}
