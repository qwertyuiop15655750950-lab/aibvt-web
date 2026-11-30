-- P0-7: Application 补名额类别字段（审核通过时管理员选定占用哪类名额）
-- 手写迁移：不用 `prisma migrate dev`，因 schema 未声明 searchVector 生成列，migrate dev 会误判要 DROP 该列。
CREATE TYPE "SlotCategory" AS ENUM ('camera', 'live', 'note', 'amateur');
ALTER TABLE "Application" ADD COLUMN "slotCategory" "SlotCategory";
