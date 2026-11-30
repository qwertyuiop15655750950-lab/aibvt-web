BEGIN;

-- CreateEnum
CREATE TYPE "CreatorContractStatus" AS ENUM ('PENDING', 'SIGNED', 'VOIDED');

-- AlterTable
ALTER TABLE "Influencer" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "SmsCode" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CreatorContract" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "templateVersion" TEXT NOT NULL,
    "contentSnapshot" TEXT NOT NULL,
    "realName" TEXT NOT NULL,
    "maskedIdCard" TEXT NOT NULL,
    "status" "CreatorContractStatus" NOT NULL DEFAULT 'PENDING',
    "signatureUrl" TEXT,
    "fileHash" TEXT,
    "signedAt" TIMESTAMP(3),
    "clientMeta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreatorContract_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CreatorContract_userId_createdAt_idx" ON "CreatorContract"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "CreatorContract_applicationId_idx" ON "CreatorContract"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "Influencer_userId_key" ON "Influencer"("userId");

-- AddForeignKey
ALTER TABLE "Influencer" ADD CONSTRAINT "Influencer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreatorContract" ADD CONSTRAINT "CreatorContract_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreatorContract" ADD CONSTRAINT "CreatorContract_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 保留历史作废协议，同一达人最多一份待签或生效协议。
CREATE UNIQUE INDEX "CreatorContract_active_user_key" ON "CreatorContract"("userId")
WHERE "status" IN ('PENDING', 'SIGNED');

COMMIT;
