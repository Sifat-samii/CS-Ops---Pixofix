DELETE FROM "AttendanceDay" WHERE "status" = 'OFF';

ALTER TYPE "AttendanceStatus" RENAME TO "AttendanceStatus_old";
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LEAVE');
ALTER TABLE "AttendanceDay"
  ALTER COLUMN "status" TYPE "AttendanceStatus"
  USING "status"::text::"AttendanceStatus";
DROP TYPE "AttendanceStatus_old";
