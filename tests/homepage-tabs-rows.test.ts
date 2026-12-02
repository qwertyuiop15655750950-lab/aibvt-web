// 首页三处改动（2026-11-10）：公告 tabs 合并、培训课程上移改名、招聘/招募各 6 个两行。
// TDD：先写测试，看它失败，再实现。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
import { createElement } from "react";
import AnnouncementTabs from "../src/components/announcement-tabs";

// vitest node 环境下 JSX 按 classic 运行时编译，组件文件本身不 import React，
// SSR 渲染前把 React 注入全局（仅测试环境，生产代码不动）。
(globalThis as { React?: typeof React }).React = React;
import { getHomeSections } from "../src/lib/home";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

type Ann = {
  id: string;
  title: string;
  source: string;
  publishedAt: Date;
  category?: { name: string } | null;
};

const news: Ann[] = [
  {
    id: "n1",
    title: "新闻标题甲",
    source: "小红书官方",
    publishedAt: new Date("2026-11-09T10:00:00+08:00"),
    category: { name: "新闻公告" },
  },
];
const policy: Ann[] = [
  {
    id: "p1",
    title: "政策标题乙",
    source: "小红书官方",
    publishedAt: new Date("2026-11-08T10:00:00+08:00"),
    category: { name: "最新政策" },
  },
];

describe("Task 1: announcement tabs", () => {
  test("tabs component has two clickable words, 新闻公告 first, 最新政策 second", () => {
    const src = read("src/components/announcement-tabs.tsx");
    expect(src).toContain("新闻公告");
    expect(src).toContain("最新政策");
    expect(src.indexOf("新闻公告")).toBeLessThan(src.indexOf("最新政策"));
    expect(src).toContain("<button");
    expect(src).toContain("aria-selected");
    expect(src).toContain('role="tablist"');
    expect(src).toContain('role="tab"');
    expect(src).toContain("More");
    expect(src).toContain("官方公告第一时间整理");
  });
  test("default tab is 新闻公告: SSR renders news list, not policy list", () => {
    const html = renderToStaticMarkup(createElement(AnnouncementTabs, { news, policy }));
    expect(html).toContain("新闻标题甲");
    expect(html).not.toContain("政策标题乙");
    expect(html).toContain('aria-selected="true"');
  });
  test("page uses AnnouncementTabs once, no longer two stacked announcement sections", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("AnnouncementTabs");
    expect(src).toContain("newsAnnouncements");
    expect(src).toContain("policyAnnouncements");
    expect(src).not.toContain('{ title: "新闻公告", items: s.newsAnnouncements');
  });
  test("tabs CSS distinguishes active vs inactive", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain(".ann-tab");
    expect(css).toContain(".ann-tab.active");
  });
});

describe("公告分类标签颜色（2026-11-10 用户定）：新闻公告字黑色，最新政策字红色", () => {
  test("新闻公告标签带 black，CSS 为墨色", () => {
    const html = renderToStaticMarkup(
      createElement(AnnouncementTabs, {
        news: [
          {
            id: "n1",
            title: "新闻标题甲",
            source: "小红书官方",
            publishedAt: new Date("2026-11-09T10:00:00+08:00"),
            category: { name: "新闻公告" },
          },
        ],
        policy: [],
      }),
    );
    expect(html).toContain('class="tag black">新闻公告');
    const css = read("src/app/globals.css");
    expect(css).toContain(".tag.black");
    expect(css.slice(css.indexOf(".tag.black"), css.indexOf(".tag.black") + 40)).toContain(
      "color:var(--ink)",
    );
  });
  test("最新政策标签默认红色，不带 black", () => {
    const html = renderToStaticMarkup(
      createElement(AnnouncementTabs, {
        news: [
          {
            id: "p1",
            title: "政策标题乙",
            source: "小红书官方",
            publishedAt: new Date("2026-11-08T10:00:00+08:00"),
            category: { name: "最新政策" },
          },
        ],
        policy: [],
      }),
    );
    expect(html).toContain('class="tag">最新政策');
    expect(html).not.toContain("tag black");
    const css = read("src/app/globals.css");
    expect(css.slice(css.indexOf(".tag{"), css.indexOf(".tag{") + 120)).toContain(
      "color:var(--red-dark)",
    ); // 2026-11-17 审查修复：小字红加深 --red-dark 达 AA（原 var(--red)）
  });
  test("公告中心列表页用同一规则", () => {
    const src = read("src/app/announcements/page.tsx");
    expect(src).toContain('"新闻公告"');
    expect(src).toContain("black");
  });
});

describe("Task 2: training section renamed and moved above jobs", () => {
  test("page title is 培训课程, not 培训课程分类, and section sits above 招聘公告", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("培训课程");
    expect(src).not.toContain("培训课程分类");
    expect(src.indexOf("培训课程")).toBeLessThan(src.indexOf("招聘公告"));
    expect(src.indexOf("招聘公告")).toBeLessThan(src.indexOf("达人招募"));
  });
});

describe("Task 3: jobs and recruits take 6, seed fills to 6 each", () => {
  test("getHomeSections asks for 6 jobs and 6 recruits", async () => {
    const calls: { kind: string; args: Record<string, unknown> }[] = [];
    const db = {
      announcement: { findMany: async () => [] },
      category: { findMany: async () => [] },
      influencer: { findMany: async () => [], count: async () => 0, groupBy: async () => [] },
      job: {
        findMany: async (args: Record<string, unknown>) => {
          calls.push({ kind: "job", args });
          return [];
        },
      },
      recruit: {
        findMany: async (args: Record<string, unknown>) => {
          calls.push({ kind: "recruit", args });
          return [];
        },
      },
    };
    await getHomeSections(db as never);
    expect(calls.find((c) => c.kind === "job")?.args.take).toBe(6);
    expect(calls.find((c) => c.kind === "recruit")?.args.take).toBe(6);
  });
  test("seed adds 3 more jobs (ids 4-6) with valid categories, isSample false", () => {
    const src = read("prisma/seed.ts");
    for (const id of ["sample-job-4", "sample-job-5", "sample-job-6"]) {
      expect(src).toContain(id);
    }
    const jobBlock = src.slice(src.indexOf("sample-job-4"));
    expect(jobBlock).toContain("isSample: false");
    for (const cat of ['category: "yunying"', 'category: "neirong"', 'category: "xiaoyuan"']) {
      expect(src).toContain(cat);
    }
    expect(src).toContain("hr@aibvt.com");
  });
  test("seed adds 3 more recruits (ids 4-6), weekend dates after 2026-11-10, isSample false", () => {
    const src = read("prisma/seed.ts");
    for (const id of ["sample-recruit-4", "sample-recruit-5", "sample-recruit-6"]) {
      expect(src).toContain(id);
    }
    const recruitBlock = src.slice(src.indexOf("sample-recruit-4"));
    expect(recruitBlock).toContain("isSample: false");
    const dates = [
      ...src.matchAll(/sample-recruit-[456][\s\S]{0,900}?eventAt: new Date\("([^"]+)"/g),
    ].map((m) => new Date(m[1]));
    expect(dates).toHaveLength(3);
    for (const d of dates) {
      expect(d.getTime()).toBeGreaterThan(new Date("2026-11-10T00:00:00+08:00").getTime());
      expect([0, 6]).toContain(d.getDay());
    }
  });
});
