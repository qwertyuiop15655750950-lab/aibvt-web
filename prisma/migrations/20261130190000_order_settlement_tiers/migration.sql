-- 总纲 5.2：订单与结算、助学金、培训登记、补贴、会员等级、定向邀约、招聘简历
-- 另含 5.1 达人分级字段（Influencer.fansCount + tier）

-- CreateEnum
CREATE TYPE "InfluencerTier" AS ENUM ('amateur', 'tail', 'waist', 'shoulder', 'head');

-- CreateEnum
CREATE TYPE "OrderServiceType" AS ENUM ('note', 'visit', 'koc', 'operation', 'package');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'in_progress', 'awaiting_accept', 'settled', 'cancelled');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('direct', 'agent');

-- CreateEnum
CREATE TYPE "SettlementParty" AS ENUM ('student', 'platform');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('draft', 'confirmed', 'paid');

-- AlterTable
ALTER TABLE "Influencer" ADD COLUMN "fansCount" INTEGER,
ADD COLUMN "tier" "InfluencerTier";

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT,
    "influencerId" TEXT,
    "serviceType" "OrderServiceType" NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "studentCents" INTEGER NOT NULL,
    "platformCents" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'pending',
    "source" "OrderSource" NOT NULL DEFAULT 'direct',
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "party" "SettlementParty" NOT NULL,
    "userId" TEXT,
    "orderCount" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "status" "SettlementStatus" NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScholarshipPayout" (
    "id" TEXT NOT NULL,
    "influencerId" TEXT,
    "period" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "isOriginal" BOOLEAN NOT NULL DEFAULT false,
    "publishedDays" INTEGER,
    "eligible" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScholarshipPayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingSignup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "school" TEXT NOT NULL,
    "major" TEXT,
    "grade" TEXT,
    "phone" TEXT NOT NULL,
    "xhsAccount" TEXT,
    "source" TEXT NOT NULL DEFAULT 'public_signup',
    "batch" TEXT,
    "accountOpened" BOOLEAN NOT NULL DEFAULT false,
    "completion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingSignup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubsidyRecord" (
    "id" TEXT NOT NULL,
    "partyType" TEXT NOT NULL,
    "partyName" TEXT NOT NULL,
    "craft" TEXT,
    "level" TEXT,
    "headcount" INTEGER NOT NULL DEFAULT 1,
    "amountCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubsidyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemberTier" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tier" "AgentTier" NOT NULL,
    "depositCents" INTEGER NOT NULL,
    "depositStatus" TEXT NOT NULL DEFAULT 'pending',
    "annualFeeCents" INTEGER NOT NULL,
    "annualFeeDueAt" TIMESTAMP(3),
    "announceQuota" INTEGER NOT NULL DEFAULT 0,
    "inviteQuota" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemberTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "influencerId" TEXT,
    "recruitId" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resume" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resume_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobApplication" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resumeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MemberTier_userId_key" ON "MemberTier"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Settlement_period_party_userId_key" ON "Settlement"("period", "party", "userId");

-- CreateIndex
CREATE INDEX "Influencer_fansCount_idx" ON "Influencer"("fansCount");

-- CreateIndex
CREATE INDEX "Order_merchantId_status_idx" ON "Order"("merchantId", "status");

-- CreateIndex
CREATE INDEX "Order_influencerId_status_idx" ON "Order"("influencerId", "status");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Settlement_period_status_idx" ON "Settlement"("period", "status");

-- CreateIndex
CREATE INDEX "ScholarshipPayout_period_rank_idx" ON "ScholarshipPayout"("period", "rank");

-- CreateIndex
CREATE INDEX "ScholarshipPayout_influencerId_period_idx" ON "ScholarshipPayout"("influencerId", "period");

-- CreateIndex
CREATE INDEX "TrainingSignup_phone_createdAt_idx" ON "TrainingSignup"("phone", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "TrainingSignup_batch_idx" ON "TrainingSignup"("batch");

-- CreateIndex
CREATE INDEX "SubsidyRecord_status_createdAt_idx" ON "SubsidyRecord"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Invitation_senderId_status_idx" ON "Invitation"("senderId", "status");

-- CreateIndex
CREATE INDEX "Invitation_influencerId_idx" ON "Invitation"("influencerId");

-- CreateIndex
CREATE INDEX "Resume_userId_idx" ON "Resume"("userId");

-- CreateIndex
CREATE INDEX "JobApplication_jobId_status_idx" ON "JobApplication"("jobId", "status");

-- CreateIndex
CREATE INDEX "JobApplication_userId_idx" ON "JobApplication"("userId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_influencerId_fkey" FOREIGN KEY ("influencerId") REFERENCES "Influencer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScholarshipPayout" ADD CONSTRAINT "ScholarshipPayout_influencerId_fkey" FOREIGN KEY ("influencerId") REFERENCES "Influencer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberTier" ADD CONSTRAINT "MemberTier_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_influencerId_fkey" FOREIGN KEY ("influencerId") REFERENCES "Influencer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobApplication" ADD CONSTRAINT "JobApplication_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobApplication" ADD CONSTRAINT "JobApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
