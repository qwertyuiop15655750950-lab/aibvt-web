-- 全国省 / 市 / 区县 / 街道结构化地区字段：筛选按省 exact、市 contains、区县 exact、街道 contains。
-- 均为可选列，旧数据不回填；city / location 继续保留原文本用于展示。

ALTER TABLE "Recruit" ADD COLUMN "province" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "street" TEXT, ADD COLUMN "regionLevel" TEXT;
ALTER TABLE "Job" ADD COLUMN "province" TEXT, ADD COLUMN "city" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "street" TEXT, ADD COLUMN "regionLevel" TEXT;
ALTER TABLE "Influencer" ADD COLUMN "province" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "street" TEXT, ADD COLUMN "regionLevel" TEXT;
ALTER TABLE "User" ADD COLUMN "province" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "street" TEXT, ADD COLUMN "regionLevel" TEXT;
ALTER TABLE "Application" ADD COLUMN "province" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "street" TEXT, ADD COLUMN "regionLevel" TEXT;

CREATE INDEX "Recruit_province_district_idx" ON "Recruit"("province", "district");
CREATE INDEX "Recruit_city_idx" ON "Recruit"("city");
CREATE INDEX "Job_province_district_idx" ON "Job"("province", "district");
CREATE INDEX "Job_city_idx" ON "Job"("city");
CREATE INDEX "Influencer_province_district_idx" ON "Influencer"("province", "district");
CREATE INDEX "Influencer_city_idx" ON "Influencer"("city");
CREATE INDEX "Application_province_district_idx" ON "Application"("province", "district");

-- 现有种子城市（江苏 · 无锡 / 苏州 / 常州）回填省，便于按省筛选立即生效；
-- 其余城市保持 province 为空，下一次在后台保存时自动补齐。
UPDATE "Recruit" SET "province" = '江苏' WHERE "province" IS NULL AND "city" IN ('无锡', '苏州', '常州');
UPDATE "Influencer" SET "province" = '江苏' WHERE "province" IS NULL AND "city" IN ('无锡', '苏州', '常州');
UPDATE "Job" SET "province" = '江苏', "city" = COALESCE("city", '无锡')
  WHERE "province" IS NULL AND "location" LIKE '江苏%无锡%';
