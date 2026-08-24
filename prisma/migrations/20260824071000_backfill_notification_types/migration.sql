UPDATE "Notification"
SET "type" = CASE
  WHEN "title" = 'Profile edit request' THEN 'PROFILE_EDIT_REQUEST'::"NotificationType"
  WHEN "title" = 'Ticket assigned to you' THEN 'ASSIGNMENT'::"NotificationType"
  WHEN "title" = 'Customer replied' THEN 'CUSTOMER_REPLY'::"NotificationType"
  WHEN "title" = 'Ticket reopened' THEN 'TICKET_UPDATE'::"NotificationType"
  WHEN "title" LIKE 'Handover %' THEN 'HANDOVER'::"NotificationType"
  WHEN "title" LIKE 'You were mentioned in %' THEN 'MENTION'::"NotificationType"
  WHEN "title" LIKE '%SLA%' THEN 'SLA_BREACH'::"NotificationType"
  ELSE "type"
END
WHERE "type" = 'SYSTEM';