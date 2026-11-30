-- CreateEnum
CREATE TYPE "AgentTier" AS ENUM ('blue', 'yellow', 'red');

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewStatus" "VerifyStatus";

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewStatus" "VerifyStatus";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "agentTier" "AgentTier";

-- AlterTable
ALTER TABLE "Verification" ADD COLUMN     "assignedAgentId" TEXT;

-- CreateIndex
CREATE INDEX "Course_ownerId_idx" ON "Course"("ownerId");

-- CreateIndex
CREATE INDEX "Job_ownerId_idx" ON "Job"("ownerId");

-- CreateIndex
CREATE INDEX "Verification_assignedAgentId_status_idx" ON "Verification"("assignedAgentId", "status");

-- AddForeignKey
ALTER TABLE "Verification" ADD CONSTRAINT "Verification_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
