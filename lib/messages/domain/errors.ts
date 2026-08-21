export const MESSAGES_ERRORS = {
  NOT_ADMIN: "Only an Admin can manage channels.",
  NOT_MEMBER: "That conversation could not be found.",
  NOT_FOUND: "That conversation could not be found.",
  MESSAGE_NOT_FOUND: "That message could not be found.",
  ARCHIVED: "This channel is archived.",
  INVALID_NAME: "Use letters, numbers, and hyphens.",
  NAME_TOO_SHORT: "Channel names must be 2–80 characters.",
  NAME_TAKEN: "A channel with that name already exists.",
  INVALID_DM: "You cannot message yourself.",
  PERSON_NOT_FOUND: "That person could not be found.",
  BODY_REQUIRED: "Write a message or attach a file.",
  BODY_TOO_LONG: "Messages can be at most 8000 characters.",
  THREAD_NOT_ALLOWED: "Threads are only in channels.",
  THREAD_PARENT: "Reply in the existing thread.",
  QUOTE_MISMATCH: "Quoted messages must be in this conversation.",
  FORWARD_TARGET: "Choose a channel or a person to forward to.",
  CANNOT_EDIT: "You can only edit your own messages.",
  CANNOT_DELETE: "You cannot delete that message.",
  ATTACHMENT: "That file could not be attached.",
  DOWNLOAD: "Attachment is not available for download.",
} as const;

export const MAX_MESSAGE_CHARS = 8000;
