CREATE TABLE "TicketRelease" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "releasedById" TEXT NOT NULL,
    "previousAssigneeId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketRelease_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketRelease_ticketId_createdAt_idx" ON "TicketRelease"("ticketId", "createdAt");

CREATE INDEX "TicketRelease_createdAt_idx" ON "TicketRelease"("createdAt");

ALTER TABLE "TicketRelease"
  ADD CONSTRAINT "TicketRelease_ticketId_fkey"
  FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicketRelease"
  ADD CONSTRAINT "TicketRelease_releasedById_fkey"
  FOREIGN KEY ("releasedById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TicketRelease"
  ADD CONSTRAINT "TicketRelease_previousAssigneeId_fkey"
  FOREIGN KEY ("previousAssigneeId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
