export const ATTENDANCE_ERRORS = {
  INVALID_RANGE: "The end date must be on or after the start date.",
  RANGE_TOO_LONG: "Choose a range of 31 days or fewer.",
  NOT_EXECUTIVE: "Only CS executives can clock in.",
  NOT_ROSTERED: "You are not rostered for this shift.",
  ON_LEAVE: "You are on leave.",
  OUTSIDE_SHIFT: "You can only clock in during your shift.",
  ALREADY_CLOCKED_IN: "Already clocked in.",
  ALREADY_SIGNED_OFF: "Already signed off.",
  NOT_CLOCKED_IN: "Clock in before signing off.",
  OPEN_WORK:
    "Sign off is blocked until every assigned ticket is closed or the incoming shift has acknowledged handover.",
  START_OVERTIME_IN_SHIFT: "Start overtime after your shift ends.",
  START_OVERTIME_ASSIGNED: "Overtime for this shift is already assigned.",
  START_OVERTIME_EXISTS: "Overtime has already started.",
} as const;
