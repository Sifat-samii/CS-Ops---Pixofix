export const HANDOVER_ERRORS = {
  EMPTY: "Select at least one open ticket.",
  NOT_OWNER: "You can only hand over tickets assigned to you.",
  NOT_OPEN: "Closed tickets cannot be handed over.",
  NO_RECIPIENT: "Pick an executive rostered on the next shift.",
  NOT_INCOMING: "Recipient is not rostered on the incoming shift.",
  SELF: "You cannot hand over to yourself.",
  SUMMARY: "Add a handover summary.",
  PENDING_EXISTS: "This ticket is already in a pending handover.",
  NOT_PENDING: "This handover is no longer pending.",
  NOT_RECIPIENT:
    "Only the incoming executive can acknowledge this handover.",
  NOT_SENDER: "Only the sender can cancel this handover.",
  DECLINE_REASON: "Add a reason when declining.",
} as const;
