CREATE TYPE "EmailResourceKind" AS ENUM ('FILE', 'BODY_IMAGE', 'DECORATIVE', 'UNKNOWN');

ALTER TABLE "Attachment"
  ADD COLUMN "gmailPartId" TEXT,
  ADD COLUMN "contentId" TEXT,
  ADD COLUMN "contentDisposition" TEXT,
  ADD COLUMN "emailResourceKind" "EmailResourceKind" NOT NULL DEFAULT 'UNKNOWN';

CREATE INDEX "Attachment_messageId_gmailPartId_idx" ON "Attachment"("messageId", "gmailPartId");
