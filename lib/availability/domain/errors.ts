export const AVAILABILITY_ERRORS = {
  NOT_EXECUTIVE: "Only CS executives can set availability.",
  NOT_CLOCKED_IN: "Clock in before setting availability.",
  ALREADY_SIGNED_OFF: "You have signed off.",
  OUTSIDE_SHIFT: "Set availability during your shift or overtime.",
} as const;
