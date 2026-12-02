/**
 * 一次性回填：给生产库现有达人按用户定的比例随机打标签
 * （50% 只笔记 / 30% 笔记+出镜 / 10% 全三 / 10% 只直播；种子固定，结果可复现）。
 * 用法：DATABASE_URL=<生产库> npx tsx prisma/backfill-tags.ts
 * 跑完打印总数与各标签命中数（120 人应为 笔记 108 / 出镜 48 / 直播 24）。
 */
import { PrismaClient } from "@prisma/client";
import { assignTagsByQuota } from "../src/lib/influencer-tags";

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.influencer.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  const map = assignTagsByQuota(
    rows.map((r) => r.id),
    20261112,
  );
  for (const [id, tags] of map) {
    await prisma.influencer.update({ where: { id }, data: { tags: tags as never } });
  }
  const all = await prisma.influencer.findMany({ select: { tags: true } });
  const has = (t: string) => all.filter((r) => (r.tags as string[]).includes(t)).length;
  console.log(
    JSON.stringify({
      total: all.length,
      note: has("note"),
      camera: has("camera"),
      live: has("live"),
    }),
  );
}

main().finally(() => prisma.$disconnect());
