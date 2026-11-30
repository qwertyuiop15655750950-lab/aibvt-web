-- CreateEnum
CREATE TYPE "MemberType" AS ENUM ('merchant', 'creator');

-- CreateEnum
CREATE TYPE "VerifyStatus" AS ENUM ('pending', 'approved', 'rejected', 'needs_info');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "memberType" "MemberType";

-- AlterTable
ALTER TABLE "Recruit" ADD COLUMN     "ownerId" TEXT;

-- CreateTable
CREATE TABLE "Verification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "memberType" "MemberType" NOT NULL,
    "status" "VerifyStatus" NOT NULL DEFAULT 'pending',
    "realName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "idCardNo" TEXT NOT NULL,
    "businessName" TEXT,
    "businessLicenseNo" TEXT,
    "licenseFile" TEXT,
    "school" TEXT,
    "studentId" TEXT,
    "studentCardFile" TEXT,
    "idFrontFile" TEXT,
    "idBackFile" TEXT,
    "note" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Verification_userId_key" ON "Verification"("userId");

-- AddForeignKey
ALTER TABLE "Verification" ADD CONSTRAINT "Verification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recruit" ADD CONSTRAINT "Recruit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
