-- AlterTable
ALTER TABLE "OvertimeEntry" ADD COLUMN "shiftId" TEXT;

UPDATE "OvertimeEntry" AS ot
SET "shiftId" = rs."shiftId"
FROM "RosterSlot" AS rs
WHERE rs."userId" = ot."userId"
  AND rs."workDate" = ot."workDate";

-- CreateIndex
CREATE INDEX "OvertimeEntry_shiftId_idx" ON "OvertimeEntry"("shiftId");

-- AddForeignKey
ALTER TABLE "OvertimeEntry" ADD CONSTRAINT "OvertimeEntry_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
