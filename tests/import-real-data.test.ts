import { afterAll, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { importRealData } from "../scripts/import-real-data";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const tag = `import-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const data = {
  influencers: [{ id: tag, name: tag, platform: "douyin", track: "meiye", amateur: false }],
  hotNotes: [{ id: tag, title: tag, creatorName: tag, platform: "douyin", track: "meiye" }],
  announcements: [
    {
      id: tag,
      title: tag,
      summary: tag,
      body: tag,
      source: "real",
      sourceUrl: "",
      publishedAt: "2026-01-01T00:00:00Z",
      tags: [],
      audience: [],
    },
  ],
  jobs: [
    { id: tag, title: tag, category: "yunying", headcount: 1, requirements: tag, applyMethod: tag },
  ],
  recruits: [
    { id: tag, title: tag, city: tag, place: tag, eventAt: "2026-01-01T00:00:00Z", content: tag },
  ],
};

afterAll(async () => {
  await db.hotNote.deleteMany({ where: { id: tag } });
  await db.announcement.deleteMany({ where: { id: tag } });
  await db.job.deleteMany({ where: { id: tag } });
  await db.recruit.deleteMany({ where: { id: tag } });
  await db.influencer.deleteMany({ where: { id: tag } });
  await db.$disconnect();
});

test("五类数据重复导入不重复且标记真实来源", async () => {
  await importRealData(data);
  await importRealData(data);
  expect(await db.influencer.count({ where: { id: tag, source: "real-import" } })).toBe(1);
  expect(await db.hotNote.count({ where: { id: tag, isSample: false } })).toBe(1);
  expect(await db.announcement.count({ where: { id: tag, isSample: false } })).toBe(1);
  expect(await db.job.count({ where: { id: tag, isSample: false } })).toBe(1);
  expect(await db.recruit.count({ where: { id: tag, isSample: false } })).toBe(1);
});

test("错误输入在任何删除前拒绝", async () => {
  await expect(
    importRealData({ influencers: [{ ...data.influencers[0], amateur: "false" }] }, true),
  ).rejects.toThrow();
  expect(await db.influencer.count({ where: { id: tag } })).toBe(1);
});

test("CLI 读取 JSON 并执行重复导入", () => {
  const dir = mkdtempSync(join(tmpdir(), "aibvt-import-"));
  try {
    const file = join(dir, "data.json");
    writeFileSync(file, JSON.stringify(data));
    const result = spawnSync(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "scripts/import-real-data.ts", file],
      { encoding: "utf8" },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("influencers");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
