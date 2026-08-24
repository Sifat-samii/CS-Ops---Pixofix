CREATE TYPE "Gender" AS ENUM ('FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY');

CREATE TYPE "ProfileEditRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User"
  ADD COLUMN "birthDate" DATE,
  ADD COLUMN "nationalId" TEXT,
  ADD COLUMN "emergencyContact" TEXT,
  ADD COLUMN "gender" "Gender";

UPDATE "User" SET "department" = 'Customer Support';

ALTER TABLE "User"
  ALTER COLUMN "department" SET DEFAULT 'Customer Support';

CREATE TABLE "ProfileEditRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "ProfileEditRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewerId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ProfileEditRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProfileEditRequest_userId_status_createdAt_idx"
  ON "ProfileEditRequest"("userId", "status", "createdAt");

CREATE INDEX "ProfileEditRequest_status_createdAt_idx"
  ON "ProfileEditRequest"("status", "createdAt");

ALTER TABLE "ProfileEditRequest"
  ADD CONSTRAINT "ProfileEditRequest_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProfileEditRequest"
  ADD CONSTRAINT "ProfileEditRequest_reviewerId_fkey"
  FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;