CREATE TABLE "WeeklyHolidayWorkingDay" (
    "date" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyHolidayWorkingDay_pkey" PRIMARY KEY ("date")
);

ALTER TABLE "WeeklyHolidayWorkingDay" ADD CONSTRAINT "WeeklyHolidayWorkingDay_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
