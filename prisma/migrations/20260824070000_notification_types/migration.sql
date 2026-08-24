CREATE TYPE "NotificationType" AS ENUM (
  'ASSIGNMENT',
  'CUSTOMER_REPLY',
  'SLA_BREACH',
  'MENTION',
  'HANDOVER',
  'PROFILE_EDIT_REQUEST',
  'TICKET_UPDATE',
  'SYSTEM'
);

ALTER TABLE "Notification"
  ADD COLUMN "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM';

CREATE INDEX "Notification_userId_type_createdAt_idx"
  ON "Notification"("userId", "type", "createdAt");