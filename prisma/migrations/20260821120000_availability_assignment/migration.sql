CREATE TYPE "AvailabilityStatus" AS ENUM ('ONLINE', 'BUSY', 'ON_BREAK');
CREATE TYPE "TicketAssignmentSource" AS ENUM ('AUTO', 'ADMIN');

CREATE TABLE "AvailabilityInterval" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "status" "AvailabilityStatus" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "AvailabilityInterval_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AvailabilityInterval_userId_endedAt_idx" ON "AvailabilityInterval"("userId", "endedAt");
CREATE INDEX "AvailabilityInterval_userId_workDate_idx" ON "AvailabilityInterval"("userId", "workDate");

ALTER TABLE "AvailabilityInterval" ADD CONSTRAINT "AvailabilityInterval_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicketAssignment" ADD COLUMN "source" "TicketAssignmentSource" NOT NULL DEFAULT 'ADMIN';
