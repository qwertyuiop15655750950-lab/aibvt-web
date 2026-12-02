import { readFile } from "node:fs/promises";
import { z } from "zod";
import { db } from "../src/lib/db";
import { scholarshipAmount, scholarshipEligible } from "../src/lib/scholarship";

const snapshot = z.object({
  period: z.string().regex(/^20\d{2}-W(?:0[1-9]|[1-4]\d|5[0-3])$/),
  // Exported platform ranking, in rank order, with reviewed authorship and source publication times.
  entries: z
    .array(
      z.object({
        noteId: z.string().min(1),
        influencerId: z.string().min(1),
        isOriginal: z.boolean(),
        publishedAt: z.string().datetime({ offset: true }),
      }),
    )
    .min(1)
    .max(1000),
});

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("请传入已核验的周榜 JSON 文件");
  const { period, entries } = snapshot.parse(JSON.parse(await readFile(file, "utf8")));
  if (new Set(entries.map((entry) => entry.noteId)).size !== entries.length)
    throw new Error("周榜存在重复笔记");
  const now = new Date();
  const count = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"scholarship:" + period}, 0))`;
    if (await tx.scholarshipPayout.count({ where: { period } })) return 0;
    const rows = [];
    for (const [index, entry] of entries.slice(0, 10).entries()) {
      const [note, creator] = await Promise.all([
        tx.hotNote.findFirst({ where: { id: entry.noteId, isSample: false, status: "published" } }),
        tx.influencer.findFirst({
          where: {
            id: entry.influencerId,
            status: "published",
            amateur: false,
            user: {
              is: {
                status: "active",
                verification: {
                  is: { status: "approved", memberType: "creator", studentId: { not: null } },
                },
              },
            },
          },
        }),
      ]);
      if (
        !note ||
        !creator ||
        note.creatorName !== creator.name ||
        note.platform !== creator.platform
      ) {
        throw new Error(`第 ${index + 1} 名的笔记或达人无法核实`);
      }
      const publishedAt = new Date(entry.publishedAt);
      if (publishedAt > now) throw new Error("笔记发布时间不能在未来");
      const { eligible } = scholarshipEligible({ isOriginal: entry.isOriginal, publishedAt, now });
      const rank = index + 1;
      rows.push({
        period,
        rank,
        influencerId: creator.id,
        isOriginal: entry.isOriginal,
        eligible,
        publishedDays: Math.floor((now.getTime() - publishedAt.getTime()) / 86400000),
        amountCents: eligible ? scholarshipAmount(rank) : 0,
      });
    }
    return (await tx.scholarshipPayout.createMany({ data: rows })).count;
  });
  console.log(`${period}：新增 ${count} 条助学金核算记录`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "核算失败");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
