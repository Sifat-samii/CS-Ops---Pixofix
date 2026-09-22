-- CreateTable
CREATE TABLE "GmailIngestRetry" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "gmailThreadId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailIngestRetry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GmailIngestRetry_mailboxId_gmailMessageId_key" ON "GmailIngestRetry"("mailboxId", "gmailMessageId");

-- CreateIndex
CREATE INDEX "GmailIngestRetry_status_nextAttemptAt_idx" ON "GmailIngestRetry"("status", "nextAttemptAt");

-- AddForeignKey
ALTER TABLE "GmailIngestRetry" ADD CONSTRAINT "GmailIngestRetry_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "EmailMailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
