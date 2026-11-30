// 首页 Hero 按截图改圆角红卡+白框，六个列表页加红色头块（2026-11-10）。
// TDD 先写测试：圆角红卡、白框（2026-11-10 18:34 用户定改回白框，深酒红框 #5E0A14 作废）、共享 PageHero、六页替换。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf-8").toLowerCase();
const pageTsx = readFileSync(path.join(root, "src/app/page.tsx"), "utf-8");

// 去掉所有 @media 块，取桌面端规则（同 hero-size.test.ts 的做法）。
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
function mobileBlocks(): string[] {
  // 按大括号深度取每个 @media (max-width:760px) 块；不用正则跨块取，
  // 否则单行写的块（如 .steps 那行）会让 [\s\S]*? 吞掉后面的桌面规则。
  const out: string[] = [];
  let from = 0;
  while (true) {
    const at = css.indexOf("@media (max-width:760px)", from);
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
    from = j + 1;
  }
  return out;
}
function mobileRule(selector: string): string {
  // 按完整选择器匹配（“.page-hero h1”不能只按末位 h1，否则会误取 .hero h1）。
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const b of mobileBlocks()) {
    const m = b.match(new RegExp(`${esc}\\{([^}]*)\\}`));
    if (m) return m[1];
  }
  return "";
}

describe("首页 Hero 按截图：圆角红卡", () => {
  test("hero 外层不再满屏红底：白底 + 上下留距", () => {
    const rule = baseRule(".hero");
    expect(rule).toContain("background:var(--bg)");
    expect(rule).not.toContain("background:var(--red)");
  });
  test("hero-in 是圆角红卡：红底、border-radius:24px", () => {
    const rule = baseRule(".hero-in");
    expect(rule).toContain("background:var(--red)");
    expect(rule).toContain("border-radius:24px");
    expect(rule).toContain("align-items:stretch");
  });
  test("首页 Hero 文案与按钮不动", () => {
    expect(pageTsx).toContain("小红书本地生活");
    expect(pageTsx).toContain("从这里学起");
    expect(pageTsx).toContain("开始学习");
    expect(pageTsx).toContain("看看达人库");
  });
});

describe("首页 Hero：白框改回（深酒红框作废）", () => {
  test("hero-logo 改回白框：background:#fff、padding:12px，等高保持", () => {
    const rule = baseRule(".hero-logo");
    expect(rule).toContain("background:#fff");
    expect(rule).toContain("padding:12px");
    expect(rule).toContain("height:100%");
    expect(rule).not.toContain("#5e0a14");
  });
  test("轮播内层圆角 8px、底色白色（不再是深酒红底）", () => {
    const rule = baseRule(".hero-carousel");
    expect(rule).toContain("border-radius:8px");
    expect(rule).toContain("background:#fff");
    expect(rule).toContain("height:100%");
  });
  test("回退静态 LOGO 内层圆角同样 8px", () => {
    expect(baseRule(".hero-logo img")).toContain("border-radius:8px");
  });
});

describe("六个列表页：共享红色头块 PageHero", () => {
  test("PageHero 组件存在：page-hero 容器 + h1 标题 + p 副标题", () => {
    const src = readFileSync(path.join(root, "src/components/page-hero.tsx"), "utf-8");
    expect(src).toContain("page-hero");
    expect(src).toContain("<h1>");
    expect(src).toContain("title");
    expect(src).toContain("sub");
  });
  test("page-hero 是红底圆角卡片：红底、border-radius:24px、白字", () => {
    const rule = baseRule(".page-hero");
    expect(rule).toContain("background:var(--red)");
    expect(rule).toContain("border-radius:24px");
    expect(rule).toContain("color:#fff");
  });
  test("六页都用 PageHero，不再用 page-head，标题副标题文案原样", () => {
    const pages: [string, string, string][] = [
      ["src/app/announcements/page.tsx", "公告中心", "小红书官方新闻、公告与政策统一收集整理"],
      ["src/app/courses/page.tsx", "培训课程", "8 大分类"],
      ["src/app/creators/page.tsx", "爆文笔记", "收录达人库里最火的 100 条笔记"],
      ["src/app/influencers/page.tsx", "达人库", "四个赛道大学生达人"],
      ["src/app/jobs/page.tsx", "招聘公告", "本站招聘不写薪资数字"],
      ["src/app/recruits/page.tsx", "达人招募", "线下活动达人招募统一在这里发布"],
    ];
    for (const [f, title, sub] of pages) {
      const src = readFileSync(path.join(root, f), "utf-8");
      expect(src).toContain("PageHero");
      expect(src).not.toContain('className="page-head"');
      expect(src).toContain(title);
      expect(src).toContain(sub);
    }
  });
  test("详情页仍可用 page-head：CSS 保留不删除", () => {
    expect(css).toContain(".page-head");
  });
});

describe("手机端：红卡与红色头块同时调整", () => {
  test("手机端 hero-in 圆角收窄保留", () => {
    const rule = mobileRule(".hero-in");
    expect(rule).toContain("border-radius:20px");
  });
  test("手机端 hero-in 左右留边、不贴屏边", () => {
    const rule = mobileRule(".hero-in");
    expect(rule).toContain("margin:0 20px");
  });
  test("手机端 page-hero 收窄 padding、标题 24px", () => {
    expect(mobileRule(".page-hero")).toContain("padding:28px 24px");
    expect(mobileRule(".page-hero h1")).toContain("font-size:24px");
  });
  test("手机端轮播仍全宽 3:2、白框保留", () => {
    expect(mobileRule(".hero-carousel")).toContain("aspect-ratio: 3 / 2");
    expect(baseRule(".hero-logo")).toContain("background:#fff");
  });
});
