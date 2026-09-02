export const FOLLOWER_ERRORS = {
  ADMIN_ONLY: "Only an Admin can change ticket followers",
  MUST_BE_STAFF: "Followers must be an active Admin or CS executive",
  ALREADY_FOLLOWING: "This person already follows the ticket",
  NOT_FOLLOWING: "This person is not following the ticket",
  CANNOT_TAKE: "Followers cannot take this ticket",
} as const;
