UPDATE "Shift"
SET "startTime" = '07:00', "endTime" = '15:00', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'shift-morning';

UPDATE "Shift"
SET "startTime" = '15:00', "endTime" = '23:00', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'shift-evening';

INSERT INTO "Shift" ("id", "name", "startTime", "endTime", "sortOrder", "active", "createdAt", "updatedAt")
VALUES ('shift-night', 'Night', '23:00', '07:00', 3, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "startTime" = EXCLUDED."startTime",
  "endTime" = EXCLUDED."endTime",
  "sortOrder" = EXCLUDED."sortOrder",
  "active" = true,
  "updatedAt" = CURRENT_TIMESTAMP;
