-- AlterTable
ALTER TABLE "AttendanceDay" ADD COLUMN "firstLoginAt" TIMESTAMP(3);
ALTER TABLE "AttendanceDay" ADD COLUMN "clockInAt" TIMESTAMP(3);
ALTER TABLE "AttendanceDay" ADD COLUMN "signOffAt" TIMESTAMP(3);

-- Auto-Present rows were never clocked in.
UPDATE "AttendanceDay" SET "status" = 'ABSENT' WHERE "status" = 'PRESENT' AND "clockInAt" IS NULL;
