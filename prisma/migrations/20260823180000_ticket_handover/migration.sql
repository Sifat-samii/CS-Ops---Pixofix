ALTER TYPE "TicketAssignmentSource" ADD VALUE 'HANDOVER';

CREATE TYPE "TicketHandoverStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'CANCELLED'
);

CREATE TABLE "TicketHandover" (
  "id" TEXT NOT NULL,
  "fromUserId" TEXT NOT NULL,
  "toUserId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "status" "TicketHandoverStatus" NOT NULL DEFAULT 'PENDING',
  "summary" TEXT NOT NULL DEFAULT '',
  "declineReason" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptedAt" TIMESTAMP(3),

  CONSTRAINT "TicketHandover_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TicketHandoverItem" (
  "id" TEXT NOT NULL,
  "handoverId" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,

  CONSTRAINT "TicketHandoverItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketHandover_fromUserId_status_idx"
  ON "TicketHandover"("fromUserId", "status");

CREATE INDEX "TicketHandover_toUserId_status_idx"
  ON "TicketHandover"("toUserId", "status");

CREATE UNIQUE INDEX "TicketHandoverItem_handoverId_ticketId_key"
  ON "TicketHandoverItem"("handoverId", "ticketId");

CREATE INDEX "TicketHandoverItem_ticketId_idx"
  ON "TicketHandoverItem"("ticketId");

ALTER TABLE "TicketHandover"
  ADD CONSTRAINT "TicketHandover_fromUserId_fkey"
  FOREIGN KEY ("fromUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TicketHandover"
  ADD CONSTRAINT "TicketHandover_toUserId_fkey"
  FOREIGN KEY ("toUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TicketHandover"
  ADD CONSTRAINT "TicketHandover_shiftId_fkey"
  FOREIGN KEY ("shiftId") REFERENCES "Shift"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TicketHandoverItem"
  ADD CONSTRAINT "TicketHandoverItem_handoverId_fkey"
  FOREIGN KEY ("handoverId") REFERENCES "TicketHandover"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicketHandoverItem"
  ADD CONSTRAINT "TicketHandoverItem_ticketId_fkey"
  FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
