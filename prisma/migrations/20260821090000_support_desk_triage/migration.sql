CREATE TYPE "TicketCategory" AS ENUM ('NEW_ORDER', 'REVISION', 'APPROVAL', 'FEEDBACK', 'COMMUNICATION', 'SYSTEM_NOTIFICATION', 'OOO_BOUNCE');
CREATE TYPE "IntakeChannel" AS ENUM ('EMAIL', 'PORTAL', 'EXTERNAL_LINK');
CREATE TYPE "FileLinkProvider" AS ENUM ('DROPBOX', 'DRIVE', 'WETRANSFER', 'CANTO', 'FILECAMP', 'FRAME_IO', 'OTHER');
CREATE TYPE "TicketPresenceState" AS ENUM ('VIEWING', 'REPLYING');

ALTER TYPE "TicketMessageDirection" ADD VALUE 'INTERNAL';

ALTER TABLE "Ticket" ADD COLUMN "category" "TicketCategory" NOT NULL DEFAULT 'COMMUNICATION';
ALTER TABLE "Ticket" ADD COLUMN "intakeChannel" "IntakeChannel" NOT NULL DEFAULT 'EMAIL';
ALTER TABLE "Ticket" ADD COLUMN "actionable" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Ticket" ADD COLUMN "projectReference" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "clientDueAt" TIMESTAMP(3);
ALTER TABLE "Ticket" ADD COLUMN "clientDueLabel" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "clientId" TEXT;

CREATE INDEX "Ticket_mailboxId_idx" ON "Ticket"("mailboxId");
CREATE INDEX "Ticket_category_idx" ON "Ticket"("category");
CREATE INDEX "Ticket_actionable_idx" ON "Ticket"("actionable");
CREATE INDEX "Ticket_projectReference_idx" ON "Ticket"("projectReference");
CREATE INDEX "Ticket_status_idx" ON "Ticket"("status");

ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TicketFileLink" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "provider" "FileLinkProvider" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TicketFileLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketFileLink_ticketId_idx" ON "TicketFileLink"("ticketId");

ALTER TABLE "TicketFileLink" ADD CONSTRAINT "TicketFileLink_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ReplyTemplate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "mailboxId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReplyTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ReplyTemplate_mailboxId_sortOrder_idx" ON "ReplyTemplate"("mailboxId", "sortOrder");

ALTER TABLE "ReplyTemplate" ADD CONSTRAINT "ReplyTemplate_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "EmailMailbox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "ReplyTemplate" ("id", "title", "body", "mailboxId", "sortOrder", "createdAt", "updatedAt") VALUES
  ('tpl_files_received', 'Files received', 'Well noted. We have received the files.', NULL, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('tpl_revision_in_progress', 'Revision in progress', 'Thank you. We are working on the revision and will update you shortly.', NULL, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('tpl_awaiting_approval', 'Awaiting approval', 'The files are ready for your review. Please let us know if you approve or have further feedback.', NULL, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('tpl_files_needed', 'Files needed', 'Please share the files (or the Dropbox / Drive / WeTransfer link) so we can proceed.', NULL, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

CREATE TABLE "TicketPresence" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "state" "TicketPresenceState" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TicketPresence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TicketPresence_ticketId_userId_key" ON "TicketPresence"("ticketId", "userId");

ALTER TABLE "TicketPresence" ADD CONSTRAINT "TicketPresence_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TicketPresence" ADD CONSTRAINT "TicketPresence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
