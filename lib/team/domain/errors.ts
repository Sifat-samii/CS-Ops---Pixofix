export const TEAM_ERRORS = {
  DUPLICATE_EMPLOYEE_ID: "That employee ID is already in use.",
  DUPLICATE_EMAIL: "That email is already in use.",
  LAST_ADMIN: "The last active Admin cannot be disabled or demoted.",
  SELF_TARGET:
    "You cannot change your own role, disable your own account, or reset your own password here.",
  NOT_FOUND: "This team member could not be found.",
  ENABLE_WITHOUT_PASSWORD: "Set a password before enabling this account.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_PHONE: "Phone must be 32 characters or fewer.",
  INVALID_JOINING_DATE: "Enter a valid joining date.",
  INVALID_NAME: "Enter a name.",
  INVALID_DESIGNATION: "Enter a designation.",
  INVALID_PROFILE_TEXT: "Use 128 characters or fewer.",
  INVALID_EMPLOYEE_ID: "Enter a valid employee ID.",
  PASSWORD_MISMATCH: "Passwords do not match.",
  STATUS_NOT_TOGGLEABLE:
    "Enable or disable is only available for active or disabled accounts.",
  DEACTIVATE_CONFIRMATION: "Type Deactivate to confirm.",
} as const;
