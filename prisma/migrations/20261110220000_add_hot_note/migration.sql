-- 爆文笔记 HotNote 表（2026-11-10）。
-- 注意：diff 原文还带了 Announcement/Course 的 searchVector DROP，已删——那是生成列，
-- Prisma schema 无法声明（见 schema.prisma 注释），由 init 迁移手工建、search.ts 在用，绝不能删。
-- CreateTable
CREATE TABLE "HotNote" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "creatorName" TEXT NOT NULL,
    "creatorBio" TEXT,
    "platform" "Platform" NOT NULL,
    "track" "Track" NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,
    "favorites" INTEGER NOT NULL DEFAULT 0,
    "noteUrl" TEXT,
    "status" "PubStatus" NOT NULL DEFAULT 'published',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HotNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HotNote_status_likes_idx" ON "HotNote"("status", "likes");

