-- AlterEnum
ALTER TYPE "LeaveType" ADD VALUE 'EARLY';

-- CreateTable
CREATE TABLE "LeaveEntitlement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "leaveType" "LeaveType" NOT NULL,
    "dayLimit" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveEntitlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LeaveEntitlement_userId_leaveType_key" ON "LeaveEntitlement"("userId", "leaveType");

-- CreateIndex
CREATE INDEX "LeaveEntitlement_userId_idx" ON "LeaveEntitlement"("userId");

-- AddForeignKey
ALTER TABLE "LeaveEntitlement" ADD CONSTRAINT "LeaveEntitlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Map retired Annual requests onto Casual so history stays on a live type.
UPDATE "LeaveRequest" SET "leaveType" = 'CASUAL' WHERE "leaveType" = 'ANNUAL';
