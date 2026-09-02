-- CreateEnum
CREATE TYPE "TicketWorkstream" AS ENUM ('CLIENT_SUPPORT', 'ORDER_DESK');

-- AlterTable
ALTER TABLE "Ticket"
  ADD COLUMN "workstream" "TicketWorkstream" NOT NULL DEFAULT 'CLIENT_SUPPORT';

-- CreateIndex
CREATE INDEX "Ticket_workstream_actionable_status_idx"
  ON "Ticket"("workstream", "actionable", "status");
