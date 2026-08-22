-- AlterTable
ALTER TABLE "RosterWeek" ADD COLUMN "isoWeekYear" INTEGER;
ALTER TABLE "RosterWeek" ADD COLUMN "isoWeek" INTEGER;

UPDATE "RosterWeek"
SET
  "isoWeekYear" = CAST(EXTRACT(ISOYEAR FROM "weekStart") AS INTEGER),
  "isoWeek" = CAST(EXTRACT(WEEK FROM "weekStart") AS INTEGER);

ALTER TABLE "RosterWeek" ALTER COLUMN "isoWeekYear" SET NOT NULL;
ALTER TABLE "RosterWeek" ALTER COLUMN "isoWeek" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "RosterWeek_isoWeekYear_isoWeek_key" ON "RosterWeek"("isoWeekYear", "isoWeek");

-- CreateIndex
CREATE INDEX "RosterWeek_isoWeekYear_isoWeek_idx" ON "RosterWeek"("isoWeekYear", "isoWeek");
