// 副页 PageHero 贴纸（2026-11-10）：六个列表页红块右侧加人物贴纸，
// 白描边透明底 PNG，突破红块上下沿；手机端隐藏。用户 2026-11-10 19:28 批方案后实施。
// TDD 先写测试：组件、六页接入、贴纸文件、CSS。
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf-8");
const heroTsx = readFileSync(path.join(root, "src/components/page-hero.tsx"), "utf-8");

function stripMedia(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const at = src.indexOf("@media", i);
    if (at === -1) {
      out += src.slice(i);
      break;
    }
    out += src.slice(i, at);
    const open = src.indexOf("{", at);
    let depth = 0;
    let j = open;
    for (; j < src.length; j++) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    i = j + 1;
  }
  return out;
}
const desktopCss = stripMedia(css);
function baseRule(selector: string): string {
  const m = desktopCss.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`));
  return m ? m[1] : "";
}
function mediaBlocks(): string[] {
  // 按花括号配对取 @media (max-width:760px) 块（不用正则非贪婪截取，
  // 后者会在块结尾格式不一致时吞掉块外的桌面规则，误取桌面值）。
  const out: string[] = [];
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf("@media (max-width:760px)", i);
    if (at === -1) break;
    const open = css.indexOf("{", at);
    let depth = 0;
    let j = open;
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    out.push(css.slice(open + 1, j));
    i = j + 1;
  }
  return out;
}
function mobileRule(selector: string): string {
  const last = selector.split(" ").pop()!;
  for (const b of mediaBlocks()) {
    const m = b.match(new RegExp(`[^{}]*${last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`));
    if (m) return m[1];
  }
  return "";
}

const PAGES: [string, string][] = [
  ["src/app/announcements/page.tsx", "announcements"],
  ["src/app/courses/page.tsx", "courses"],
  ["src/app/creators/page.tsx", "creators"],
  ["src/app/influencers/page.tsx", "influencers"],
  ["src/app/jobs/page.tsx", "jobs"],
  ["src/app/recruits/page.tsx", "recruits"],
];

describe("PageHero 贴纸：组件", () => {
  test("PageHero 接受 sticker 参数，渲染 page-hero-sticker 图片（装饰图，aria-hidden）", () => {
    expect(heroTsx).toContain("sticker");
    expect(heroTsx).toContain("page-hero-sticker");
    expect(heroTsx).toContain('aria-hidden');
    expect(heroTsx).toContain("has-sticker");
  });
});

describe("PageHero 贴纸：六页接入", () => {
  test("六页都传 sticker，路径为 /stickers/<页>.png", () => {
    for (const [f, slug] of PAGES) {
      const src = readFileSync(path.join(root, f), "utf-8");
      expect(src).toContain(`/stickers/${slug}.png`);
    }
  });
  test("六页标题副标题文案原样（贴纸只加图，不改文案）", () => {
    const checks: [string, string, string][] = [
      ["src/app/announcements/page.tsx", "公告中心", "小红书官方新闻、公告与政策统一收集整理"],
      ["src/app/courses/page.tsx", "培训课程", "8 大分类"],
      ["src/app/creators/page.tsx", "爆文笔记", "收录达人库里最火的 100 条笔记"],
      ["src/app/influencers/page.tsx", "达人库", "四个赛道大学生达人"],
      ["src/app/jobs/page.tsx", "招聘公告", "本站招聘不写薪资数字"],
      ["src/app/recruits/page.tsx", "达人招募", "线下活动达人招募统一在这里发布"],
    ];
    for (const [f, title, sub] of checks) {
      const src = readFileSync(path.join(root, f), "utf-8");
      expect(src).toContain(title);
      expect(src).toContain(sub);
    }
  });
});

describe("PageHero 贴纸：图片文件", () => {
  test("六张贴纸都在 public/stickers/，是带透明通道的 PNG（IHDR 色彩类型 6）", () => {
    for (const [, slug] of PAGES) {
      const p = path.join(root, "public/stickers", `${slug}.png`);
      expect(existsSync(p)).toBe(true);
      expect(statSync(p).size).toBeGreaterThan(100 * 1024);
      const buf = readFileSync(p);
      expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(buf[25]).toBe(6);
    }
  });
});

describe("PageHero 贴纸：CSS 定位", () => {
  test("page-hero 相对定位，贴纸绝对定位、突破上下沿（top 负值、定高 240px）", () => {
    expect(baseRule(".page-hero")).toContain("position:relative");
    const rule = baseRule(".page-hero-sticker");
    expect(rule).toContain("position:absolute");
    expect(rule).toContain("top:-44px");
    expect(rule).toContain("height:240px");
    expect(rule).toContain("pointer-events:none");
  });
  test("有贴纸的红块留出右侧空间、顶部留白（文字不压贴纸）", () => {
    const rule = baseRule(".page-hero.has-sticker");
    expect(rule).toContain("margin-top:52px");
    expect(rule).toContain("padding-right:240px");
  });
  test("手机端隐藏贴纸，有贴纸的红块恢复常规边距", () => {
    expect(mobileRule(".page-hero-sticker")).toContain("display:none");
    expect(mobileRule(".page-hero.has-sticker")).toContain("padding-right:24px");
  });
});
