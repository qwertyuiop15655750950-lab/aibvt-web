// 只导爆文笔记 100 条（幂等）：供生产库用——完整 seed.ts 会在生产库 120 位达人处触发
// “总数须为 110” 的对账抛错，改跑本脚本只 upsert HotNote。
// 用法：DATABASE_URL=... npx tsx prisma/seed-hot-notes.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseInfluencerMarkdown, type Track } from "../src/lib/seed-parse";
import { buildHotNoteSeeds } from "../src/lib/hot-notes";

const prisma = new PrismaClient();
const DOCS = path.resolve(__dirname, "../../docs");
const TRACKS: { file: string; track: Track }[] = [
  { file: "influencers-v2-meiye.md", track: "meiye" },
  { file: "influencers-v2-meizhuang.md", track: "meizhuang" },
  { file: "influencers-v2-lvyou.md", track: "lvyou" },
  { file: "influencers-v2-shenghuo.md", track: "shenghuo" },
];

async function main() {
  const all = TRACKS.flatMap(({ file, track }) =>
    parseInfluencerMarkdown(readFileSync(path.join(DOCS, file), "utf-8"), track),
  );
  for (const n of buildHotNoteSeeds(all)) {
    await prisma.hotNote.upsert({
      where: { id: n.id },
      update: {
        title: n.title,
        creatorName: n.creatorName,
        creatorBio: n.creatorBio,
        platform: n.platform,
        track: n.track,
        likes: n.likes,
        comments: n.comments,
        shares: n.shares,
        favorites: n.favorites,
      },
      create: { ...n, status: "published", isSample: false },
    });
  }
  const count = await prisma.hotNote.count({ where: { status: "published" } });
  console.log("爆文笔记计数：", count);
  if (count !== 100) throw new Error(`爆文笔记须为 100 条，实得 ${count}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
