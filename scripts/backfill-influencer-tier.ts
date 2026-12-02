// 达人分级回填（总纲 5.1/6.3）：为既有 Influencer 行解析 followerText → fansCount，并据此落 tier。
// 幂等：只处理 fansCount 为 null 的行，可重复运行；不编造数字，无法解析的留 null（保持「未公开」）。
// 用法：DATABASE_URL=... npx tsx scripts/backfill-influencer-tier.ts
import { PrismaClient } from "@prisma/client";
import { parseFanCount, tierOf } from "../src/lib/influencer-tier";

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.influencer.findMany({
    where: { fansCount: null },
    select: { id: true, name: true, followerText: true },
  });
  let updated = 0;
  let skipped = 0;
  for (const r of rows) {
    const fansCount = parseFanCount(r.followerText);
    if (fansCount === null) {
      skipped++;
      continue;
    }
    await prisma.influencer.update({
      where: { id: r.id },
      data: { fansCount, tier: tierOf(fansCount).id },
    });
    updated++;
  }
  console.log(
    `达人分级回填完成：扫描 ${rows.length}，更新 ${updated}，跳过（无粉丝数字）${skipped}`,
  );
}

main()
  .catch((e) => {
    console.error("回填失败：", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
