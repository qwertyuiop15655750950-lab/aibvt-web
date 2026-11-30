// Hero 轮播尺寸（2026-11-10）：图片高度与红色版块等高；画框 2026-11-10 晚按用户截图由白框改为深酒红框（#5E0A14），
// 2026-11-10 18:34 用户定改回白框（padding:12px），并按原图比例调：卡片上下内边距收窄、右侧红边加宽。
// TDD 先写测试：桌面端拉伸等高、手机端全宽 3:2。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf-8");
const carouselTsx = readFileSync(path.join(root, "src/components/hero-carousel.tsx"), "utf-8");

// 取某选择器的第一条规则体（桌面端，media 外）：先去掉所有 @media 块再匹配，
// 否则会误取到文件靠前的手机 media 块里的同名规则。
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

describe("Hero 轮播尺寸：桌面端与红色版块等高", () => {
  test("hero-in 拉伸对齐（align-items:stretch），右列不再按自身高度居中", () => {
    expect(baseRule(".hero-in")).toContain("align-items:stretch");
  });
  test("hero-logo 改回白框：height:100%、padding:12px、background:#fff（2026-11-10 晚用户定，深酒红框作废）", () => {
    const rule = baseRule(".hero-logo");
    expect(rule).toContain("height:100%");
    expect(rule).toContain("padding:12px");
    expect(rule).toContain("background:#fff");
    expect(rule).not.toContain("#5E0A14");
  });
  test("hero-in 按原图比例：上下内边距收窄（24px/20px）、右侧红边加宽（96px，约卡宽 8%）", () => {
    const rule = baseRule(".hero-in");
    expect(rule).toContain("padding:24px 96px 20px 40px");
  });
  test("桌面端轮播填满白框：height:100%，不再固定 aspect-ratio", () => {
    const rule = baseRule(".hero-carousel");
    expect(rule).toContain("height:100%");
    expect(rule).not.toContain("aspect-ratio");
  });
  test("回退静态 LOGO 同样填满白框：height:100% + object-fit:cover", () => {
    const rule = baseRule(".hero-logo img");
    expect(rule).toContain("height:100%");
    expect(rule).toContain("object-fit:cover");
  });
});

describe("Hero 轮播尺寸：手机端全宽 3:2", () => {
  // 手机 media 块里某选择器的规则体（选择器可带祖先，如 .hero .hero-carousel）。
  function mobileRule(selector: string): string {
    const blocks = [...css.matchAll(/@media \(max-width:760px\)\{([\s\S]*?)\n  \}/g)];
    const last = selector.split(" ").pop()!;
    for (const b of blocks) {
      const m = b[1].match(new RegExp(`[^{}]*${last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`));
      if (m) return m[1];
    }
    return "";
  }
  test("手机端取消 340px 上限，轮播全宽", () => {
    expect(css).not.toContain("max-width:340px");
    expect(mobileRule(".hero-logo")).toContain("max-width:none");
  });
  test("手机端轮播恢复固定比例 3:2（height:auto，不再拉伸等高）", () => {
    const rule = mobileRule(".hero-carousel");
    expect(rule).toContain("height:auto");
    expect(rule).toContain("aspect-ratio: 3 / 2");
  });
  test("手机端轮播规则特异度高于桌面规则（.hero .hero-carousel），不被文件末尾的桌面规则覆盖", () => {
    expect(css).toContain(".hero .hero-carousel{height:auto;aspect-ratio: 3 / 2;}");
  });
  test("手机端图片按视口宽度取图，不再按 340px 取图", () => {
    expect(carouselTsx).toContain("(max-width: 760px) 100vw");
    expect(carouselTsx).not.toContain("340px");
  });
});
