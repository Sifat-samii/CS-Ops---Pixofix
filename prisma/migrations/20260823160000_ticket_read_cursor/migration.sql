-- CreateTable
CREATE TABLE "TicketReadCursor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TicketReadCursor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TicketReadCursor_userId_ticketId_key" ON "TicketReadCursor"("userId", "ticketId");

-- CreateIndex
CREATE INDEX "TicketReadCursor_ticketId_idx" ON "TicketReadCursor"("ticketId");

-- AddForeignKey
ALTER TABLE "TicketReadCursor" ADD CONSTRAINT "TicketReadCursor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketReadCursor" ADD CONSTRAINT "TicketReadCursor_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
