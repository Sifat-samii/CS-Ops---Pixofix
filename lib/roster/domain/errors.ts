export const ROSTER_ERRORS = {
  NOT_FOUND: "This roster week could not be found.",
  SHIFT_NOT_FOUND: "That shift type could not be found.",
  PERSON_NOT_FOUND: "That person could not be rostered.",
  ADMIN_NOT_ROSTERABLE: "Admins are not assigned to shifts.",
  WEEK_EXISTS: "A roster already exists for that week.",
  NOT_DRAFT: "Only a draft roster can be published.",
  RESET_PUBLISHED:
    "Next week is already published. Reset only replaces a draft.",
  DATE_OUTSIDE_WEEK: "That date is outside this roster week.",
  INVALID_SHIFT_NAME: "Enter a shift name.",
  INVALID_SHIFT_TIME: "Enter shift times as HH:mm.",
  SHIFT_END_BEFORE_START: "Shift start and end must be different times.",
  DUPLICATE_SHIFT: "A shift with that name already exists.",
  LEAVE_CONFLICT:
    "This person has approved leave that day. Confirm to assign anyway.",
  COMPANY_HOLIDAY: "That date is a company holiday. People cannot be rostered.",
  WEEKLY_HOLIDAY: "That date is a weekly holiday. People cannot be rostered.",
  WEEKLY_HOLIDAY_NOT_SUNDAY: "Only Sunday can be toggled as a weekly holiday.",
  NOT_ADMIN: "Only an Admin can change the weekly holiday.",
  BASE_SHIFT_LOCKED: "Morning, Evening, and Night cannot be removed.",
  READ_ONLY: "Published history cannot be edited.",
  CSV_EMPTY: "Upload a CSV file.",
  CSV_TOO_LARGE: "That CSV is too large. Use a file under 512 KB.",
  CSV_NO_SHIFT_HEADERS: "This file does not look like a weekly shift roster.",
  CSV_NO_MATCHES: "No executives in this file could be matched to the roster.",
  CSV_NEXT_WEEK_PUBLISHED:
    "Next week is already published. Import only works on a draft.",
} as const;
