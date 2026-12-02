import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { isDirectWorkLink, parseInfluencerMarkdown, reconcileSeed } from "../src/lib/seed-parse";

// 达人源数据文件（旧版虚构种子源）在交接包中未随源码一起打包：
// 缺失时优雅跳过依赖这些 md 的用例，纯函数用例照常执行。
const docs = path.resolve(__dirname, "../../docs");
const tracks = [
  { file: "influencers-v2-meiye.md", track: "meiye" as const, expected: 27 },
  { file: "influencers-v2-meizhuang.md", track: "meizhuang" as const, expected: 26 },
  { file: "influencers-v2-lvyou.md", track: "lvyou" as const, expected: 27 },
  { file: "influencers-v2-shenghuo.md", track: "shenghuo" as const, expected: 30 },
];
const hasSources = tracks.every((t) => existsSync(path.join(docs, t.file)));

describe.skipIf(!hasSources)("Task 11 seed reconciliation (依赖 docs/influencers-v2-*.md)", () => {
  test("per-track counts are 27/26/27/30, total 110", () => {
    let total = 0;
    for (const t of tracks) {
      const rows = parseInfluencerMarkdown(readFileSync(path.join(docs, t.file), "utf-8"), t.track);
      expect(rows).toHaveLength(t.expected);
      total += rows.length;
    }
    expect(total).toBe(110);
  });
  test("no cross-track duplicate name+platform", () => {
    const all = tracks.flatMap((t) =>
      parseInfluencerMarkdown(readFileSync(path.join(docs, t.file), "utf-8"), t.track),
    );
    const report = reconcileSeed(all);
    expect(report.duplicates).toHaveLength(0);
    expect(report.total).toBe(110);
  });
  test("rows without public follower source are not imported", () => {
    const all = tracks.flatMap((t) =>
      parseInfluencerMarkdown(readFileSync(path.join(docs, t.file), "utf-8"), t.track),
    );
    const report = reconcileSeed(all);
    expect(report.skippedNoFollower).toHaveLength(0);
    expect(report.imported).toBe(110);
  });
  test("direct-link classification: 12 direct, 98 need review", () => {
    const all = tracks.flatMap((t) =>
      parseInfluencerMarkdown(readFileSync(path.join(docs, t.file), "utf-8"), t.track),
    );
    const report = reconcileSeed(all);
    expect(report.direct).toBe(12);
    expect(report.needsReview).toBe(98);
  });
  test("city 未公开/未查到 becomes null", () => {
    const rows = parseInfluencerMarkdown(
      readFileSync(path.join(docs, "influencers-v2-meiye.md"), "utf-8"),
      "meiye",
    );
    const noCity = rows.filter((r) => r.city === null);
    expect(noCity.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.city === null || !r.city.includes("未公开"))).toBe(true);
  });
});

describe("Task 11 seed reconciliation (纯函数)", () => {
  test("isDirectWorkLink classifies correctly", () => {
    expect(isDirectWorkLink("https://www.douyin.com/video/7538102903027928370")).toBe(true);
    expect(isDirectWorkLink("https://www.douyin.com/shipin/7451434282410805299")).toBe(true);
    expect(isDirectWorkLink("https://www.douyin.com/user/MS4wLjABAAAAwSu")).toBe(false);
    expect(isDirectWorkLink("https://dy.feigua.cn/rank/fans/15/day/20261027.html")).toBe(false);
    expect(isDirectWorkLink("未找到可核实的单条直链，App 内补")).toBe(false);
    expect(isDirectWorkLink(null)).toBe(false);
  });
  test("seed is idempotent by name+platform+track (upsert key in seed.ts)", () => {
    expect(
      readFileSync(path.join(path.resolve(__dirname, ".."), "prisma/seed.ts"), "utf-8"),
    ).toContain("upsert");
  });
});
