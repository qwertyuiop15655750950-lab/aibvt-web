// 达人标签（2026-11-12 用户定）：笔记/出镜/直播多选标签 + 笔记素人（公开页不显示）；
// 筛选三行（平台/达人类型/赛道）；卡片三色圆点（有=彩色、无=灰）；申请自选、审核带入、后台可改；
// 现有达人按 50% 笔记 / 30% 笔记+出镜 / 10% 全三 / 10% 只直播 随机回填。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
import { createElement } from "react";
import { assignTagsByQuota, parseCreatorTags } from "../src/lib/influencer-tags";
import { influencerCardView } from "../src/lib/influencer-view";
import { validateApplication } from "../src/lib/apply";
import TalentCard from "../src/components/talent-card";

// vitest node 环境下 JSX 按 classic 运行时编译，组件文件本身不 import React，
// SSR 渲染前把 React 注入全局（仅测试环境，生产代码不动）。
(globalThis as { React?: typeof React }).React = React;

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("标签配额分配（随机但可复现）", () => {
  const ids120 = Array.from({ length: 120 }, (_, i) => `id-${i}`);
  test("120 人：60 笔记 / 36 笔记+出镜 / 12 全三 / 12 只直播", () => {
    const m = assignTagsByQuota(ids120, 20261112);
    expect(m.size).toBe(120);
    const sets = [...m.values()].map((t) => t.join("+"));
    expect(sets.filter((s) => s === "note").length).toBe(60);
    expect(sets.filter((s) => s === "note+camera").length).toBe(36);
    expect(sets.filter((s) => s === "note+camera+live").length).toBe(12);
    expect(sets.filter((s) => s === "live").length).toBe(12);
    // 筛选命中数：笔记 108、出镜 48、直播 24
    const has = (tag: string) => [...m.values()].filter((t) => t.includes(tag as never)).length;
    expect(has("note")).toBe(108);
    expect(has("camera")).toBe(48);
    expect(has("live")).toBe(24);
  });
  test("同一种子结果一致；110 人按 55/33/11/11", () => {
    const a = assignTagsByQuota(ids120, 42);
    const b = assignTagsByQuota(ids120, 42);
    expect([...a.entries()]).toEqual([...b.entries()]);
    const ids110 = Array.from({ length: 110 }, (_, i) => `s-${i}`);
    const m = assignTagsByQuota(ids110, 7);
    const sets = [...m.values()].map((t) => t.join("+"));
    expect(sets.filter((s) => s === "note").length).toBe(55);
    expect(sets.filter((s) => s === "note+camera").length).toBe(33);
    expect(sets.filter((s) => s === "note+camera+live").length).toBe(11);
    expect(sets.filter((s) => s === "live").length).toBe(11);
  });
  test("parseCreatorTags 只留合法值、去重、按固定顺序", () => {
    expect(parseCreatorTags(["live", "bogus", "note", "live", 3, null])).toEqual(["note", "live"]);
    expect(parseCreatorTags([])).toEqual([]);
  });
});

describe("数据库与视图", () => {
  test("schema：CreatorTag 枚举 + Influencer/Application 字段", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("enum CreatorTag");
    const inf = schema.slice(
      schema.indexOf("model Influencer"),
      schema.indexOf("model Influencer") + 800,
    );
    expect(inf).toContain("tags");
    expect(inf).toContain("CreatorTag[]");
    expect(inf).toContain("amateur");
    const app = schema.slice(
      schema.indexOf("model Application"),
      schema.indexOf("model Application") + 800,
    );
    expect(app).toContain("CreatorTag[]");
  });
  test("influencerCardView 透传 tags，无 tags 时为空数组", () => {
    const base = {
      name: "A",
      platform: "douyin",
      track: "meiye",
      city: null,
      followerText: null,
      workTitle: null,
      workUrl: null,
      isDirectLink: false,
    };
    expect(influencerCardView({ ...base, tags: ["camera"] }).tags).toEqual(["camera"]);
    expect(influencerCardView(base).tags).toEqual([]);
  });
});

describe("卡片三色圆点", () => {
  test("有标签亮色、无标签灰色，顺序 直/镜/笔", () => {
    const html = renderToStaticMarkup(
      createElement(TalentCard, {
        t: {
          name: "测试达人",
          platform: "xiaohongshu",
          track: "meiye",
          city: null,
          fansDisplay: "10万",
          workTitle: null,
          hasSource: false,
          sourceUrl: null,
          tags: ["note", "live"],
        },
      }),
    );
    expect(html).toContain("tag-dot live on");
    expect(html).toContain("tag-dot camera off");
    expect(html).toContain("tag-dot note on");
    expect(html.indexOf("直")).toBeLessThan(html.indexOf("镜"));
    expect(html.indexOf("镜")).toBeLessThan(html.indexOf("笔"));
  });
  test("圆点配色：直黄、镜红、笔绿、无为灰", () => {
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.tag-dot\.live\.on\{[^}]*#FFB020/);
    expect(css).toMatch(/\.tag-dot\.camera\.on\{[^}]*var\(--red\)/);
    expect(css).toMatch(/\.tag-dot\.note\.on\{[^}]*#1FB355/);
    expect(css).toMatch(/\.tag-dot\.off\{[^}]*#C9C9C9/);
  });
});

describe("达人库筛选三行 + 素人不显示", () => {
  const src = read("src/app/influencers/page.tsx");
  test("行序：平台 < 达人类型 < 赛道", () => {
    expect(src.indexOf("全部平台")).toBeGreaterThan(-1);
    expect(src.indexOf("全部达人")).toBeGreaterThan(src.indexOf("全部平台"));
    expect(src.indexOf("全部赛道")).toBeGreaterThan(src.indexOf("全部达人"));
  });
  test("按 kind 筛选（多标签命中）、排除素人、链接保留 kind", () => {
    expect(src).toContain("kind");
    expect(src).toContain("...publicInfluencerWhere");
    expect(read("src/lib/creator-eligibility.ts")).toContain("amateur: false");
    expect(src).toContain("tags: { has:");
    expect(src).toContain('params.set("kind"');
  });
  test("首页达人查询同样排除素人", () => {
    const home = read("src/lib/home.ts");
    expect((home.match(/where: (?:\{ \.\.\.)?publicInfluencerWhere/g) ?? []).length).toBe(3);
  });
});

describe("申请自选 + 审核带入 + 后台可改", () => {
  const base = { city: "无锡", track: "meiye", contact: "wx123" };
  test("申请校验：标签必选至少一个且须合法", () => {
    expect(validateApplication({ ...base }).ok).toBe(false);
    expect(validateApplication({ ...base, tags: [] }).errors.join("")).toContain("标签");
    expect(validateApplication({ ...base, tags: ["note"] }).ok).toBe(true);
    expect(validateApplication({ ...base, tags: ["bogus"] }).ok).toBe(false);
  });
  test("申请表单有标签多选，提交动作解析 tags", () => {
    const page = read("src/app/apply/page.tsx");
    expect(page).toContain('name="tags"');
    expect(page).toContain('type="checkbox"');
    expect(page).toContain('"note", "camera", "live"');
    expect(read("src/actions/applications.ts")).toContain('getAll("tags")');
  });
  test("入驻时建立达人档案带入 tags，招募审核仍保留素人名额", () => {
    const review = read("src/lib/review.ts");
    expect(review).toContain("tags: app.tags");
    expect(review).toContain("amateur");
  });
  test("后台达人新建/编辑可改标签与素人", () => {
    const admin = read("src/actions/admin.ts");
    expect(admin).toContain("parseCreatorTags");
    const page = read("src/app/admin/influencers/page.tsx");
    expect(page).toContain('name="tags"');
    expect(page).toContain('name="amateur"');
  });
  test("种子用同一套配额分配写 tags", () => {
    expect(read("prisma/seed.ts")).toContain("assignTagsByQuota");
  });
});
