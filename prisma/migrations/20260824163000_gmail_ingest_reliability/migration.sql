ALTER TABLE "EmailSyncCursor"
ADD COLUMN "lastSuccessfulSyncAt" TIMESTAMP(3),
ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN "lastError" TEXT,
ADD COLUMN "consecutiveFailureCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "EmailSyncCursor"
SET "lastSuccessfulSyncAt" = "updatedAt",
    "lastAttemptAt" = "updatedAt";