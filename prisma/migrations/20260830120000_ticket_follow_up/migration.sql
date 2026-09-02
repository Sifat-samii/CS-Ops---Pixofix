DROP INDEX "Ticket_mailboxId_gmailThreadId_key";

ALTER TABLE "Ticket" ADD COLUMN "followUpOfId" TEXT;

CREATE INDEX "Ticket_mailboxId_gmailThreadId_idx"
  ON "Ticket"("mailboxId", "gmailThreadId");

CREATE INDEX "Ticket_followUpOfId_idx" ON "Ticket"("followUpOfId");

CREATE UNIQUE INDEX "Ticket_mailboxId_gmailThreadId_open_key"
  ON "Ticket"("mailboxId", "gmailThreadId")
  WHERE "status" <> 'CLOSED';

ALTER TABLE "Ticket"
  ADD CONSTRAINT "Ticket_followUpOfId_fkey"
  FOREIGN KEY ("followUpOfId") REFERENCES "Ticket"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
