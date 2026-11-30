-- CreateEnum
CREATE TYPE "Role" AS ENUM ('member', 'admin', 'super_admin');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'suspended');

-- CreateEnum
CREATE TYPE "AnnStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "CatScope" AS ENUM ('announcement', 'course');

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('beginner', 'intermediate', 'advanced');

-- CreateEnum
CREATE TYPE "CourseSource" AS ENUM ('owned', 'external', 'licensed');

-- CreateEnum
CREATE TYPE "PubStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('douyin', 'xiaohongshu', 'shipinhao');

-- CreateEnum
CREATE TYPE "Track" AS ENUM ('meiye', 'meizhuang', 'lvyou', 'shenghuo');

-- CreateEnum
CREATE TYPE "AppStatus" AS ENUM ('pending', 'approved', 'rejected', 'needs_info');

-- CreateEnum
CREATE TYPE "JobCat" AS ENUM ('yunying', 'neirong', 'xiaoyuan');

-- CreateEnum
CREATE TYPE "RecruitStatus" AS ENUM ('open', 'closing_soon', 'full');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "nickname" TEXT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'member',
    "city" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "categoryId" TEXT,
    "tags" TEXT[],
    "audience" TEXT[],
    "status" "AnnStatus" NOT NULL DEFAULT 'draft',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "scope" "CatScope" NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL DEFAULT 'beginner',
    "teacher" TEXT,
    "coverUrl" TEXT,
    "source" "CourseSource" NOT NULL DEFAULT 'external',
    "sourceUrl" TEXT,
    "videoUrl" TEXT,
    "durationMin" INTEGER,
    "status" "PubStatus" NOT NULL DEFAULT 'draft',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lesson" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT,
    "videoUrl" TEXT,

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Creator" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "track" TEXT,
    "avatarUrl" TEXT,
    "bio" TEXT,
    "homeUrl" TEXT NOT NULL,
    "featuredTitle" TEXT,
    "featuredCoverUrl" TEXT,
    "featuredUrl" TEXT,
    "status" "PubStatus" NOT NULL DEFAULT 'draft',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Creator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Influencer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "track" "Track" NOT NULL,
    "city" TEXT,
    "followerText" TEXT,
    "avatarUrl" TEXT,
    "workTitle" TEXT,
    "workUrl" TEXT,
    "isDirectLink" BOOLEAN NOT NULL DEFAULT true,
    "status" "PubStatus" NOT NULL DEFAULT 'published',
    "source" TEXT NOT NULL DEFAULT 'seed-v2',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Influencer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "city" TEXT NOT NULL,
    "track" "Track" NOT NULL,
    "contact" TEXT NOT NULL,
    "email" TEXT,
    "accountUrl" TEXT,
    "accountName" TEXT,
    "bio" TEXT,
    "recruitId" TEXT,
    "status" "AppStatus" NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "JobCat" NOT NULL,
    "headcount" INTEGER NOT NULL,
    "requirements" TEXT NOT NULL,
    "applyMethod" TEXT NOT NULL,
    "status" "PubStatus" NOT NULL DEFAULT 'draft',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recruit" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "eventAt" TIMESTAMP(3) NOT NULL,
    "content" TEXT NOT NULL,
    "needCamera" INTEGER NOT NULL DEFAULT 0,
    "gotCamera" INTEGER NOT NULL DEFAULT 0,
    "needLive" INTEGER NOT NULL DEFAULT 0,
    "gotLive" INTEGER NOT NULL DEFAULT 0,
    "needNote" INTEGER NOT NULL DEFAULT 0,
    "gotNote" INTEGER NOT NULL DEFAULT 0,
    "needAmateur" INTEGER NOT NULL DEFAULT 0,
    "gotAmateur" INTEGER NOT NULL DEFAULT 0,
    "feePerPerson" INTEGER,
    "status" "RecruitStatus" NOT NULL DEFAULT 'open',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Recruit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Announcement_status_publishedAt_idx" ON "Announcement"("status", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX "Course_categoryId_status_idx" ON "Course"("categoryId", "status");

-- CreateIndex
CREATE INDEX "Lesson_courseId_order_idx" ON "Lesson"("courseId", "order");

-- CreateIndex
CREATE INDEX "Influencer_track_platform_status_idx" ON "Influencer"("track", "platform", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Influencer_name_platform_track_key" ON "Influencer"("name", "platform", "track");

-- CreateIndex
CREATE INDEX "Application_status_createdAt_idx" ON "Application"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_recruitId_fkey" FOREIGN KEY ("recruitId") REFERENCES "Recruit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 全文搜索：searchVector 生成列 + GIN 索引（Prisma schema 无法声明生成列，见 schema.prisma 注释）
ALTER TABLE "Announcement" ADD COLUMN "searchVector" tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce("title", '') || ' ' || coalesce("summary", ''))) STORED;
CREATE INDEX "Announcement_searchVector_idx" ON "Announcement" USING GIN ("searchVector");
ALTER TABLE "Course" ADD COLUMN "searchVector" tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce("title", '') || ' ' || coalesce("summary", ''))) STORED;
CREATE INDEX "Course_searchVector_idx" ON "Course" USING GIN ("searchVector");
