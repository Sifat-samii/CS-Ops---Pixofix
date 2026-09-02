-- CreateEnum
CREATE TYPE "TicketViewSort" AS ENUM (
  'NEWEST',
  'OLDEST',
  'LAST_ACTIVITY',
  'FIRST_RESPONSE_DUE',
  'PRIORITY_HIGH'
);

-- AlterTable
ALTER TABLE "Ticket"
  ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "TicketView" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "conditions" JSONB NOT NULL,
  "sort" "TicketViewSort" NOT NULL DEFAULT 'NEWEST',
  "adminOnly" BOOLEAN NOT NULL DEFAULT false,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TicketView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TicketView_slug_key" ON "TicketView"("slug");

-- CreateIndex
CREATE INDEX "TicketView_adminOnly_position_idx"
  ON "TicketView"("adminOnly", "position");

-- CreateIndex
CREATE INDEX "Ticket_tags_idx" ON "Ticket" USING GIN ("tags" array_ops);

-- AddForeignKey
ALTER TABLE "TicketView"
  ADD CONSTRAINT "TicketView_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
