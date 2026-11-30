// 手机导航两行（2026-11-10）：手机端菜单栏横向溢出（达人库被截断），改为两行四列。
// 7 个标签统一 4 字（站内统一改，电脑端同步）；手机端 nav.main 用 grid 4 列排成 4+3。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

// 按花括号配对抽出所有 @media (max-width:760px) 块（文件里有 3 个）
function media760Blocks(css: string): string[] {
  const blocks: string[] = [];
  const re = /@media \(max-width:760px\)\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) {
    let depth = 0;
    let i = m.index + m[0].length - 1;
    for (; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    blocks.push(css.slice(m.index, i + 1));
  }
  return blocks;
}

describe("手机导航：两行四列", () => {
  test("7 个导航标签统一 4 字", () => {
    const nav = read("src/components/site-nav.tsx");
    const labels = [...nav.matchAll(/label:\s*"([^"]+)"/g)].map((x) => x[1]);
    expect(labels).toEqual(["书院首页", "公告中心", "培训课程", "爆文笔记", "人气达人", "企业招聘", "达人招募"]);
    for (const l of labels) expect([...l].length).toBe(4);
  });
  test("手机端 nav.main 是 grid 四列（4+3 两行），不再单行 flex 溢出", () => {
    const css = read("src/app/globals.css");
    const blocks = media760Blocks(css);
    expect(blocks.length).toBeGreaterThan(0);
    const navDecls = blocks
      .flatMap((b) => [...b.matchAll(/nav\.main\{([^}]*)\}/g)].map((x) => x[1]))
      .join(" ");
    expect(navDecls).toContain("display:grid");
    expect(navDecls).toContain("repeat(4,1fr)");
    expect(navDecls).not.toContain("display:flex");
  });
  test("电脑端一行放得下：导航链接内边距收窄，登录不换行", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("padding:9px 10px");
    expect(read("src/components/site-nav.tsx")).toContain("whitespace-nowrap");
  });
});

describe("手机端 CTA 进导航第二行第四格（2026-11-10 用户定）", () => {
  test("导航内有成为达人（4 字），顶栏六字按钮保留给电脑端", () => {
    const nav = read("src/components/site-nav.tsx");
    const navOpen = nav.indexOf('<nav className="main"');
    const navClose = nav.indexOf("</nav>", navOpen);
    expect(navOpen).toBeGreaterThan(-1);
    const inner = nav.slice(navOpen, navClose);
    expect(inner).toContain("nav-cta-m");
    expect(inner).toContain("成为达人");
    expect(inner).toContain('href="/apply"');
    // 顶栏六字按钮仍在 <nav> 外，只给电脑端用
    expect(nav.slice(navClose)).toContain("申请成为达人");
  });
  test("电脑端隐藏手机 CTA，手机端隐藏顶栏 CTA、导航内 CTA 红底白字", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain(".nav-cta-m{display:none;}");
    const blocks = media760Blocks(css);
    const all = blocks.join(" ");
    expect(all).toContain(".nav-cta{display:none;}");
    const m = all.match(/nav\.main a\.nav-cta-m\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("background:var(--red)");
    expect(m![1]).toContain("color:#fff");
    expect(m![1]).toContain("white-space:nowrap");
  });
});

describe("手机端登录“录”字与“爆文笔记”“记”字对齐（2026-11-10 用户定）", () => {
  test("登录 margin-right 公式使录字左缘与记字左缘对齐（两段文字右缘齐平）", () => {
    const nav = read("src/components/site-nav.tsx");
    expect(nav).toContain("nav-login");
    const css = read("src/app/globals.css");
    const blocks = media760Blocks(css);
    const all = blocks.join(" ");
    const m = all.match(/\.nav-login\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("margin-left:auto");
    expect(m![1]).toContain("margin-right:calc(12.5% - 30.25px)");
  });
});

describe("顶栏 LOGO + 第一校长（2026-11-17 用户定）", () => {
  const nav = read("src/components/site-nav.tsx");
  const css = read("src/app/globals.css");
  test("顶栏只用新 LOGO 图（爱多橙 × 小红书横版），紧裁版 1200×220", () => {
    expect(nav).toContain("/logos/aiduocheng-xiaohongshu-wide.png");
    expect(nav).toContain("width={1200}");
    expect(nav).toContain("height={220}");
    expect(nav).not.toContain("xiaohongshu.png");
  });
  test("LOGO 尺寸：桌面高 32px、手机 28px（等比，width:auto）", () => {
    expect(css).toMatch(/\.brand img\{height:32px;width:auto;\}/);
    const mobile = css.slice(css.indexOf("@media (max-width:760px)"));
    expect(mobile).toMatch(/\.brand img\{height:28px;\}/);
  });
  test("LOGO 右侧带「第一校长」，不带「红薯商书院」", () => {
    expect(nav).toContain("brand-text");
    expect(nav).toContain("第一校长");
    expect(nav).not.toContain("红薯商书院");
    expect(nav).not.toContain("site-name");
    expect(css).toMatch(/\.brand \.brand-text\{font-size:20px;font-weight:700;letter-spacing:\.5px;white-space:nowrap;\}/);
    const mobile = css.slice(css.indexOf("@media (max-width:760px)"));
    expect(mobile).toMatch(/\.brand \.brand-text\{font-size:17px;\}/);
  });
});
