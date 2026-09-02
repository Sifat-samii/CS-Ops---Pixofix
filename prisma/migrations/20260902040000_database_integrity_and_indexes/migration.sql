-- Protect the Closed-is-final partial unique (already created in 20260830120000).
CREATE UNIQUE INDEX IF NOT EXISTS "Ticket_mailboxId_gmailThreadId_open_key"
  ON "Ticket"("mailboxId", "gmailThreadId")
  WHERE "status" <> 'CLOSED';

ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "ticketId" TEXT;

CREATE INDEX IF NOT EXISTS "AuditLog_ticketId_timestamp_idx" ON "AuditLog"("ticketId", "timestamp");

DO $$
BEGIN
  ALTER TABLE "AuditLog"
    ADD CONSTRAINT "AuditLog_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

UPDATE "AuditLog"
SET "ticketId" = "details"->>'ticketId'
WHERE "ticketId" IS NULL
  AND COALESCE("details"->>'ticketId', '') <> ''
  AND EXISTS (
    SELECT 1 FROM "Ticket" AS ticket
    WHERE ticket."id" = "AuditLog"."details"->>'ticketId'
  );

CREATE UNIQUE INDEX IF NOT EXISTS "AvailabilityInterval_userId_open_key"
  ON "AvailabilityInterval"("userId")
  WHERE "endedAt" IS NULL;

-- POC/CC only: INTERNAL staff addresses (danielle@pixofix.com, etc.) may repeat.
CREATE UNIQUE INDEX IF NOT EXISTS "ClientContact_email_lower_key"
  ON "ClientContact"(lower("email"))
  WHERE "email" IS NOT NULL AND "kind" IN ('POC', 'CC');

DO $$
BEGIN
  ALTER TABLE "LeaveRequest"
    ADD CONSTRAINT "LeaveRequest_date_range_check"
    CHECK ("endDate" >= "startDate");
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "RosterWeek"
    ADD CONSTRAINT "RosterWeek_date_range_check"
    CHECK ("weekEnd" >= "weekStart");
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "OvertimeEntry"
    ADD CONSTRAINT "OvertimeEntry_extraMinutes_check"
    CHECK ("extraMinutes" > 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "DirectPair"
    ADD CONSTRAINT "DirectPair_user_order_check"
    CHECK ("userIdLow" < "userIdHigh");
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "EmailEvent"
    ADD CONSTRAINT "EmailEvent_status_check"
    CHECK (
      "status" IN (
        'QUEUED',
        'PROCESSING',
        'PROCESSED',
        'FAILED',
        'NEEDS_FULL_SYNC'
      )
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION leave_request_prevent_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('PENDING', 'APPROVED') THEN
    IF EXISTS (
      SELECT 1
      FROM "LeaveRequest" AS other
      WHERE other."userId" = NEW."userId"
        AND other.id <> NEW.id
        AND other.status IN ('PENDING', 'APPROVED')
        AND daterange(other."startDate", other."endDate", '[]') &&
            daterange(NEW."startDate", NEW."endDate", '[]')
    ) THEN
      RAISE EXCEPTION 'That range overlaps another pending or approved request.'
        USING ERRCODE = 'exclusion_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS leave_request_prevent_overlap ON "LeaveRequest";
CREATE TRIGGER leave_request_prevent_overlap
  BEFORE INSERT OR UPDATE OF "userId", "startDate", "endDate", "status"
  ON "LeaveRequest"
  FOR EACH ROW
  EXECUTE FUNCTION leave_request_prevent_overlap();

CREATE INDEX IF NOT EXISTS "Ticket_workstream_actionable_status_createdAt_idx"
  ON "Ticket"("workstream", "actionable", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "Ticket_updatedAt_idx" ON "Ticket"("updatedAt");

CREATE INDEX IF NOT EXISTS "Ticket_firstResponseDueAt_idx" ON "Ticket"("firstResponseDueAt");

CREATE INDEX IF NOT EXISTS "Ticket_firstResponseDueAt_open_idx"
  ON "Ticket"("firstResponseDueAt")
  WHERE "firstRespondedAt" IS NULL AND "status" <> 'CLOSED';

CREATE INDEX IF NOT EXISTS "Ticket_status_resolvedAt_idx" ON "Ticket"("status", "resolvedAt");

CREATE INDEX IF NOT EXISTS "Ticket_clientId_createdAt_idx" ON "Ticket"("clientId", "createdAt");

CREATE INDEX IF NOT EXISTS "TicketHandover_workDate_status_idx"
  ON "TicketHandover"("workDate", "status");

CREATE INDEX IF NOT EXISTS "Notification_userId_type_createdAt_idx"
  ON "Notification"("userId", "type", "createdAt");

CREATE INDEX IF NOT EXISTS "Notification_userId_unread_idx"
  ON "Notification"("userId", "createdAt")
  WHERE "readAt" IS NULL;

CREATE INDEX IF NOT EXISTS "SopScenario_procedureId_idx" ON "SopScenario"("procedureId");

CREATE INDEX IF NOT EXISTS "SopStep_scenarioId_idx" ON "SopStep"("scenarioId");

DROP SEQUENCE IF EXISTS ticket_number_seq;
