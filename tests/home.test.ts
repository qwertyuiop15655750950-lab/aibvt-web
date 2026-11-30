import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { getHomeSections } from "../src/lib/home";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 5 homepage", () => {
  test("首页仅一个 h1，并实时核对签约资格", () => {
    const src = read("src/app/page.tsx");
    expect((src.match(/<h1[\s>]/g) || []).length).toBe(1);
    expect(src).toContain('dynamic = "force-dynamic"');
  });
  test("home sections take fixed counts 4/3/3", async () => {
    const db = {
      announcement: { findMany: async () => Array.from({ length: 4 }, (_, i) => ({ id: `a${i}` })) },
      category: { findMany: async () => Array.from({ length: 8 }, (_, i) => ({ id: `g${i}` })) },
      influencer: {
        findMany: async () => Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, name: `F${i}` })),
        count: async () => 110,
        groupBy: async () => [
          { platform: "douyin", _count: 56 },
          { platform: "xiaohongshu", _count: 54 },
        ],
      },
      job: { findMany: async () => Array.from({ length: 3 }, (_, i) => ({ id: `j${i}` })) },
      recruit: { findMany: async () => Array.from({ length: 3 }, (_, i) => ({ id: `r${i}` })) },
    };
    const s = await getHomeSections(db as never);
    expect(s.announcements).toHaveLength(4);
    expect(s.categories).toHaveLength(8);
    expect(s.influencers).toHaveLength(6);
    expect(s.jobs).toHaveLength(3);
    expect(s.recruits).toHaveLength(3);
    expect(s.influencerTotal).toBe(110);
    expect(s.influencerDy).toBe(56);
    expect(s.influencerXhs).toBe(54);
  });
  test("footer disclaimer present in layout", () => {
    expect(read("src/app/layout.tsx")).toContain("本站非小红书官方网站，与小红书官方无关。");
  });
  test("首页与公告 tabs 的 more 链接通通是 More，不再有“全部X→/进入达人库→”", () => {
    for (const f of ["src/app/page.tsx", "src/components/announcement-tabs.tsx"]) {
      const src = read(f);
      expect(src).toContain("More");
      for (const old of ["全部课程", "全部招聘", "全部招募", "全部公告", "进入达人库"]) {
        expect(src).not.toContain(old);
      }
    }
  });
  test("首页有爆文笔记版块：标题 + 前 5 名 + More 跳 /creators", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("爆文笔记");
    expect(src).toContain('href="/creators"');
    expect(src).toContain("hotNotes");
  });
  test("getHomeSections 返回按热度排好的前 5 条爆文笔记", async () => {
    const notes = Array.from({ length: 7 }, (_, i) => ({
      id: `n${i}`,
      likes: 100 - i * 10,
      comments: 10,
      shares: 0,
      favorites: 0,
    }));
    const db = {
      announcement: { findMany: async () => [] },
      category: { findMany: async () => [] },
      influencer: { findMany: async () => [], count: async () => 0, groupBy: async () => [] },
      job: { findMany: async () => [] },
      recruit: { findMany: async () => [] },
    };
    const s = await getHomeSections(db as never, async () => notes.slice(0, 5).map((n, i) => ({ ...n, rank: i + 1, score: n.likes + n.comments })));
    expect(s.hotNotes).toHaveLength(5);
    expect((s.hotNotes as { id: string; rank: number; score: number }[]).map((n) => n.id)).toEqual(["n0", "n1", "n2", "n3", "n4"]);
    expect((s.hotNotes as { rank: number }[]).map((n) => n.rank)).toEqual([1, 2, 3, 4, 5]);
    expect((s.hotNotes as { score: number }[])[0].score).toBe(110);
  });
});
