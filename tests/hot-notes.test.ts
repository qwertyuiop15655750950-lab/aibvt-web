// 爆文笔记（2026-11-10）：原“博主”版块改名，内容改为达人库爆文笔记排行榜。
// 排名 = 点赞+评论+转发+收藏；100 条拟真笔记、20 条翻页；前三红字详情、第四起只看标题；
// 下架申请入口保留；六页副标题统一 3 行（PageHero subLines）。
// TDD 先写测试。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { buildHotNoteSeeds, hotScore, rankNotes, HOT_NOTES_PAGE_SIZE } from "../src/lib/hot-notes";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function subLinesOf(pageFile: string): string[] {
  const src = read(pageFile);
  const m = src.match(/subLines=\{\[([\s\S]*?)\]\}/);
  expect(m, `${pageFile} 须传 subLines`).not.toBeNull();
  const body = m![1];
  // 每行一个元素（字符串字面量或模板字面量开头），模板里的 ${...} 含引号不另计
  return body.split("\n").map((l) => l.trim()).filter((l) => l.startsWith('"') || l.startsWith("`"));
}

describe("爆文笔记：排名规则", () => {
  test("热度 = 点赞+评论+转发+收藏", () => {
    expect(hotScore({ likes: 100, comments: 20, shares: 30, favorites: 50 })).toBe(200);
  });
  test("rankNotes 按热度降序排、名次 1..N、同分按 id 升序稳定", () => {
    const ranked = rankNotes([
      { id: "b", likes: 10, comments: 0, shares: 0, favorites: 0 },
      { id: "a", likes: 5, comments: 5, shares: 0, favorites: 0 },
      { id: "c", likes: 100, comments: 0, shares: 0, favorites: 0 },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3]);
    expect(ranked[0].score).toBe(100);
  });
  test("每页 20 条", () => {
    expect(HOT_NOTES_PAGE_SIZE).toBe(20);
  });
});

describe("爆文笔记：种子 100 条", () => {
  const rows = Array.from({ length: 110 }, (_, i) => ({
    name: `达人${i + 1}`,
    platform: (i % 2 === 0 ? "xiaohongshu" : "douyin") as "xiaohongshu" | "douyin",
    track: (["meiye", "meizhuang", "lvyou", "shenghuo"] as const)[i % 4],
  }));
  test("生成 100 条、标题唯一、热度严格递减、作者均来自达人库", () => {
    const notes = buildHotNoteSeeds(rows);
    expect(notes).toHaveLength(100);
    expect(new Set(notes.map((n) => n.title)).size).toBe(100);
    const scores = notes.map(hotScore);
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThan(scores[i - 1]);
    const names = new Set(rows.map((r) => r.name));
    for (const n of notes) expect(names.has(n.creatorName)).toBe(true);
    for (const n of notes) {
      expect(n.likes).toBeGreaterThan(0);
      expect(n.comments).toBeGreaterThan(0);
      expect(n.shares).toBeGreaterThan(0);
      expect(n.favorites).toBeGreaterThan(0);
      expect(n.creatorBio.length).toBeGreaterThan(0);
    }
  });
  test("种子文件用 HotNote 模型幂等导入 100 条（sample-hotnote-1..100）", () => {
    const seed = read("prisma/seed.ts");
    expect(seed).toContain("hotNote");
    expect(seed).toContain("buildHotNoteSeeds");
    expect(read("src/lib/hot-notes.ts")).toContain("sample-hotnote-");
  });
  test("模型 HotNote 有标题、作者、简介、四项数据、状态与 isSample", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("model HotNote");
    for (const f of ["title", "creatorName", "creatorBio", "likes", "comments", "shares", "favorites", "status", "isSample"]) {
      expect(schema).toContain(f);
    }
  });
});

describe("爆文笔记：页面", () => {
  test("导航改名：菜单是“爆文笔记”（仍走 /creators 路由），不再有“博主”菜单", () => {
    const nav = read("src/components/site-nav.tsx");
    expect(nav).toContain('"/creators"');
    expect(nav).toContain("爆文笔记");
    expect(nav).not.toContain('"博主"');
  });
  test("页面标题与描述是爆文笔记", () => {
    const src = read("src/app/creators/page.tsx");
    expect(src).toContain("爆文笔记");
    expect(src).toContain("爆文笔记排行榜");
  });
  test("前三名红字、展示账号名/笔记名/简介与四项数据；第四起只看标题", () => {
    const src = read("src/app/creators/page.tsx");
    expect(src).toContain("hot-top");
    expect(src).toContain("rank <= 3");
    for (const w of ["点赞", "评论", "转发", "收藏", "creatorName", "creatorBio"]) expect(src).toContain(w);
    expect(src).toContain("只展示笔记名称");
  });
  test("20 条翻页：page 参数、上一页/下一页、共 5 页", () => {
    const src = read("src/app/creators/page.tsx");
    expect(src).toContain("HOT_NOTES_PAGE_SIZE");
    expect(src).toContain("上一页");
    expect(src).toContain("下一页");
    expect(src).toContain("searchParams");
  });
  test("下架申请入口保留（举报、抄袭非原创可申请下架），指向独立下架页", () => {
    const src = read("src/app/creators/page.tsx");
    expect(src).toContain("下架申请入口");
    expect(src).toContain("/apply/takedown");
    expect(src).not.toContain("/apply#takedown");
  });
});

describe("六页副标题：统一 3 行", () => {
  test("PageHero 支持 subLines，每行独立成行", () => {
    const hero = read("src/components/page-hero.tsx");
    expect(hero).toContain("subLines");
    expect(read("src/app/globals.css")).toContain(".page-hero .sub-line");
  });
  test("六页 subLines 各有 3 行", () => {
    for (const f of [
      "src/app/announcements/page.tsx",
      "src/app/courses/page.tsx",
      "src/app/creators/page.tsx",
      "src/app/influencers/page.tsx",
      "src/app/jobs/page.tsx",
      "src/app/recruits/page.tsx",
    ]) {
      expect(subLinesOf(f)).toHaveLength(3);
    }
  });
  test("副标题最多 3 行（超了精简）；招募副标题不再有费用免责句", () => {
    for (const f of [
      "src/app/announcements/page.tsx",
      "src/app/courses/page.tsx",
      "src/app/creators/page.tsx",
      "src/app/influencers/page.tsx",
      "src/app/jobs/page.tsx",
      "src/app/recruits/page.tsx",
    ]) {
      expect(subLinesOf(f).length).toBeLessThanOrEqual(3);
    }
    expect(read("src/app/recruits/page.tsx")).not.toContain("费用数字仅为参考数");
    expect(read("src/app/recruits/page.tsx")).not.toContain("本站不做交易");
  });
});

describe("首页爆文笔记：前三标题红渐变（2026-11-17 用户定）", () => {
  test("首页前三名标题按名次挂 hot-t 类，第四名起不挂（保持原黑）", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("hot-t${n.rank}");
    expect(src).toContain("n.rank <= 3");
  });
  test("三档红逐档变浅且加粗，2026-11-17 用户定加深达 AA（对白 ≥4.5：6.05/5.01/4.56）", () => {
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.hot-t1\{color:#C21833;font-weight:700;\}/);
    expect(css).toMatch(/\.hot-t2\{color:var\(--red-dark\);font-weight:700;\}/);
    expect(css).toMatch(/\.hot-t3\{color:#DE2E4C;font-weight:700;\}/);
  });
});

describe("爆文行手机排版（2026-11-17 用户报障：标题被挤成竖排单字）", () => {
  test("标题 span 有 hot-title 类并 flex:1 + min-width:0，不再被 nowrap 元信息挤压", () => {
    expect(read("src/app/page.tsx")).toContain("hot-title");
    expect(read("src/app/creators/page.tsx")).toContain("hot-title");
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.hot-row \.hot-title\{flex:1;min-width:0;\}/);
  });
  test("≤760px 元信息换到标题下方一行（flex-wrap + 整行基底）", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain(".hot-row{flex-wrap:wrap;}");
    expect(css).toMatch(/\.hot-row \.hot-meta\{flex-basis:100%;margin-left:38px;white-space:normal;\}/);
  });
});
