-- Retire IN_PROGRESS: Open now means assigned and being worked.
UPDATE "Ticket" SET status = 'OPEN' WHERE status = 'IN_PROGRESS';
UPDATE "TicketStatusEvent" SET "fromStatus" = 'OPEN' WHERE "fromStatus" = 'IN_PROGRESS';
UPDATE "TicketStatusEvent" SET "toStatus" = 'OPEN' WHERE "toStatus" = 'IN_PROGRESS';

UPDATE "TicketView"
SET conditions = jsonb_set(
  conditions,
  '{statuses}',
  COALESCE(
    (
      SELECT jsonb_agg(DISTINCT mapped)
      FROM (
        SELECT CASE
          WHEN elem = 'IN_PROGRESS' THEN 'OPEN'
          ELSE elem
        END AS mapped
        FROM jsonb_array_elements_text(conditions -> 'statuses') AS elem
      ) AS remapped
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_typeof(conditions -> 'statuses') = 'array'
  AND conditions -> 'statuses' @> '"IN_PROGRESS"'::jsonb;

-- The partial unique index compares status to CLOSED; drop it while the enum is replaced.
DROP INDEX "Ticket_mailboxId_gmailThreadId_open_key";

ALTER TABLE "Ticket" ALTER COLUMN "status" DROP DEFAULT;

ALTER TYPE "TicketStatus" RENAME TO "TicketStatus_old";
CREATE TYPE "TicketStatus" AS ENUM (
  'NEW',
  'OPEN',
  'PENDING_CUSTOMER',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED'
);

ALTER TABLE "Ticket"
  ALTER COLUMN "status" TYPE "TicketStatus"
  USING (
    CASE
      WHEN "status"::text = 'IN_PROGRESS' THEN 'OPEN'
      ELSE "status"::text
    END
  )::"TicketStatus";

ALTER TABLE "TicketStatusEvent"
  ALTER COLUMN "fromStatus" TYPE "TicketStatus"
  USING (
    CASE
      WHEN "fromStatus" IS NULL THEN NULL
      WHEN "fromStatus"::text = 'IN_PROGRESS' THEN 'OPEN'
      ELSE "fromStatus"::text
    END
  )::"TicketStatus";

ALTER TABLE "TicketStatusEvent"
  ALTER COLUMN "toStatus" TYPE "TicketStatus"
  USING (
    CASE
      WHEN "toStatus"::text = 'IN_PROGRESS' THEN 'OPEN'
      ELSE "toStatus"::text
    END
  )::"TicketStatus";

ALTER TABLE "Ticket" ALTER COLUMN "status" SET DEFAULT 'NEW'::"TicketStatus";

CREATE UNIQUE INDEX "Ticket_mailboxId_gmailThreadId_open_key"
  ON "Ticket"("mailboxId", "gmailThreadId")
  WHERE "status" <> 'CLOSED'::"TicketStatus";

DROP TYPE "TicketStatus_old";
