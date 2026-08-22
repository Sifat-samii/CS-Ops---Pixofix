CREATE TABLE "RosterPatternSlot" (
    "id" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterPatternSlot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RosterPatternSlot_userId_weekday_key" ON "RosterPatternSlot"("userId", "weekday");

CREATE INDEX "RosterPatternSlot_shiftId_idx" ON "RosterPatternSlot"("shiftId");

ALTER TABLE "RosterPatternSlot" ADD CONSTRAINT "RosterPatternSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RosterPatternSlot" ADD CONSTRAINT "RosterPatternSlot_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
