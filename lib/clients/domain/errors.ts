export const CLIENT_ERRORS = {
  INVALID_INTERNAL_NAME: "Enter an internal name of 128 characters or fewer.",
  INVALID_COMPANY_NAME: "Company name must be 256 characters or fewer.",
  INVALID_COUNTRY: "Country must be 64 characters or fewer.",
  INVALID_TIME_ZONE: "Time zone must be 32 characters or fewer.",
  INVALID_NOTES: "Notes must be 2000 characters or fewer.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_CONTACT_NAME: "Contact name must be 128 characters or fewer.",
  INVALID_CONTACT: "A contact needs a name or an email.",
  DUPLICATE_INTERNAL_NAME: "That internal name is already in use.",
  DUPLICATE_CONTACT_EMAIL: "That email is already on another client.",
  NOT_FOUND: "This client could not be found.",
} as const;
