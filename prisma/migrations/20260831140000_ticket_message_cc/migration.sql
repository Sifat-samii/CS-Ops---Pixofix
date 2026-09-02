-- AlterTable
ALTER TABLE "TicketMessage" ADD COLUMN "ccAddresses" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
