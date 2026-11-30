// 公告拆分与首页补满（2026-11-10）：新闻公告 / 最新政策各 3 条，招聘、招募各 3 个。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { getHomeSections } from "../src/lib/home";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 1: seed categories and fill content", () => {
  test("seed creates 新闻公告 and 最新政策 categories, drops 平台政策", () => {
    const src = read("prisma/seed.ts");
    expect(src).toContain("新闻公告");
    expect(src).toContain("最新政策");
    expect(src).toContain('sample-cat-ann-1');
    expect(src).toContain('sample-cat-ann-2');
    expect(src).not.toContain("平台政策");
    expect(src).not.toContain("sample-cat-ann-0");
  });
  test("existing announcements reclassified in seed", () => {
    const src = read("prisma/seed.ts");
    // sample-ann-1 新规解读 -> 最新政策 (sample-cat-ann-2); sample-ann-2 认证流程 -> 新闻公告 (sample-cat-ann-1)
    expect(src).toMatch(/sample-ann-1[\s\S]{0,600}sample-cat-ann-2/);
    expect(src).toMatch(/sample-ann-2[\s\S]{0,600}sample-cat-ann-1/);
  });
  test("seed adds 4 fictional announcements, isSample false, no fake official links", () => {
    const src = read("prisma/seed.ts");
    for (const title of [
      "红薯商书院首期达人训练营开营",
      "校园探店活动回顾：南长街周末探店",
      "小红书社区规范要点梳理：达人发笔记前必读",
      "本地生活商家入驻资料清单说明",
    ]) {
      expect(src).toContain(title);
    }
    expect(src).not.toContain("explore/674");
    expect(src).toContain("https://www.xiaohongshu.com");
  });
  test("seed adds 1 job and 2 recruits", () => {
    const src = read("prisma/seed.ts");
    expect(src).toContain("sample-job-3");
    expect(src).toContain("短视频剪辑岗");
    expect(src).toContain("sample-recruit-2");
    expect(src).toContain("崇安寺商圈探店招募");
    expect(src).toContain("sample-recruit-3");
    expect(src).toContain("蠡湖景区旅拍招募");
  });
});

describe("Task 2: homepage split", () => {
  test("getHomeSections returns news/policy announcements, 3 each, filtered by category", async () => {
    // 2026-11-17 查询合并后：公告只查一次（无分类条件），mock 返回带分类的混合列表，
    // 由 getHomeSections 在内存按分类拆分——断言的行为契约（各 3 条、分类正确）不变。
    const calls: Record<string, unknown>[] = [];
    const db = {
      announcement: {
        findMany: async (args: Record<string, unknown>) => {
          calls.push(args);
          return Array.from({ length: 8 }, (_, i) => {
            const name = i % 2 === 0 ? "新闻公告" : "最新政策";
            return { id: `${name}-${i}`, title: `${name} ${i}`, category: { name } };
          });
        },
      },
      category: { findMany: async () => [] },
      influencer: { findMany: async () => [], count: async () => 0, groupBy: async () => [] },
      job: { findMany: async () => [] },
      recruit: { findMany: async () => [] },
    };
    const s = await getHomeSections(db as never);
    expect(s.newsAnnouncements).toHaveLength(3);
    expect(s.policyAnnouncements).toHaveLength(3);
    expect((s.newsAnnouncements as { title: string }[])[0].title).toContain("新闻公告");
    expect((s.policyAnnouncements as { title: string }[])[0].title).toContain("最新政策");
    // 合并后契约：只发 1 条公告查询，where 只有 status=published、不带分类过滤（分类在内存拆）。
    expect(calls).toHaveLength(1);
    expect((calls[0].where as { status: string }).status).toBe("published");
    expect((calls[0].where as { category?: unknown }).category).toBeUndefined();
  });
  test("page shows one announcement tabs block, not two stacked sections", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("AnnouncementTabs");
    expect(src).toContain("newsAnnouncements");
    expect(src).toContain("policyAnnouncements");
    expect(src).not.toContain('{ title: "新闻公告", items: s.newsAnnouncements');
    const tabs = read("src/components/announcement-tabs.tsx");
    expect(tabs).toContain("新闻公告");
    expect(tabs).toContain("最新政策");
  });
});

describe("Task 3: admin sync", () => {
  test("admin announcement list/create uses announcement-scope categories", () => {
    expect(read("src/lib/announcements.ts")).toContain('scope: "announcement"');
    expect(read("src/app/admin/announcements/page.tsx")).toContain("listAnnouncementCategories");
  });
});
