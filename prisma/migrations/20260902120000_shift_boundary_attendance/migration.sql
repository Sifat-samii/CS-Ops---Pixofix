-- AlterTable
ALTER TABLE "OvertimeEntry" ADD COLUMN "startedAt" TIMESTAMP(3);
ALTER TABLE "OvertimeEntry" ADD COLUMN "endedAt" TIMESTAMP(3);

ALTER TABLE "OvertimeEntry" DROP CONSTRAINT IF EXISTS "OvertimeEntry_extraMinutes_check";
ALTER TABLE "OvertimeEntry" ADD CONSTRAINT "OvertimeEntry_extraMinutes_check"
  CHECK ("extraMinutes" >= 0);

-- CreateEnum
CREATE TYPE "TicketReleaseCause" AS ENUM ('EXECUTIVE', 'AUTO_SIGN_OFF');

-- AlterTable
ALTER TABLE "TicketRelease" ADD COLUMN "cause" "TicketReleaseCause" NOT NULL DEFAULT 'EXECUTIVE';

-- CreateIndex
CREATE INDEX "TicketRelease_cause_createdAt_idx" ON "TicketRelease"("cause", "createdAt");
