-- 三端账号（邮箱/手机/微信）+ 实名加密防重 + 短信验证码 + 爆文排序下推准备
-- 说明：searchVector / score 生成列均不在 schema.prisma 声明（Prisma 不支持生成列语法），
-- 由各自迁移用原生 SQL 追加；后续 prisma migrate diff 会误报要删它们，属已知现象（见交接文档第 8 节）。

-- 1) User：账号字段多端化（邮箱/密码改可选，新增手机/微信/头像）
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "phone" TEXT;
ALTER TABLE "User" ADD COLUMN "wechatOpenId" TEXT;
ALTER TABLE "User" ADD COLUMN "wechatUnionId" TEXT;
ALTER TABLE "User" ADD COLUMN "avatarUrl" TEXT;

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_wechatOpenId_key" ON "User"("wechatOpenId");
CREATE UNIQUE INDEX "User_wechatUnionId_key" ON "User"("wechatUnionId");

-- 2) Verification：实名防重哈希（idCardNo 改为密文/掩码存储，语义变化，列类型不变）
ALTER TABLE "Verification" ADD COLUMN "idCardHash" TEXT;
CREATE UNIQUE INDEX "Verification_idCardHash_key" ON "Verification"("idCardHash");

-- 3) SmsCode：短信验证码（PG 表替代 Redis）
CREATE TABLE "SmsCode" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'login',
    "ip" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SmsCode_phone_createdAt_idx" ON "SmsCode"("phone", "createdAt" DESC);
CREATE INDEX "SmsCode_ip_createdAt_idx" ON "SmsCode"("ip", "createdAt" DESC);

-- 4) HotNote：爆文排序下推准备——score 生成列 + 复合索引（status, score desc, id）
ALTER TABLE "HotNote" ADD COLUMN "score" INTEGER GENERATED ALWAYS AS (("likes" + "comments" + "shares" + "favorites")) STORED;
CREATE INDEX "HotNote_status_score_id_idx" ON "HotNote"("status", "score" DESC, "id" ASC);
