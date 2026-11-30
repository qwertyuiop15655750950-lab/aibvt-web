// 全站审查建议项修复（2026-11-17 第二批，用户定「能修的修掉」）：
// 邮箱规范化、bcrypt 12+72 字节、登录时序、JSON-LD 转义、feed ISR、公告查询合并、
// 死代码、原子守卫、上传魔数、索引、aria-current、tabs 方向键、轮播焦点暂停、
// 手机 ext 不隐藏、贴纸 picture、标题层级、catch 日志。
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { hashPassword, normalizeEmail, validateSignup, verifyPassword } from "../src/lib/auth-helpers";
import { jsonLdString } from "../src/lib/seo";
import { sniffImageExt } from "../src/lib/uploads";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("第二批：账号与安全小修", () => {
  test("邮箱规范化：去空格 + 小写", () => {
    expect(normalizeEmail("  A@X.com ")).toBe("a@x.com");
    const auth = read("src/actions/auth.ts");
    expect(auth).toContain("normalizeEmail(input.email)");
    expect(read("src/lib/auth.ts")).toContain("normalizeEmail(");
  });
  test("bcrypt 成本 12 且旧哈希仍可验；密码 >72 字节被拒", async () => {
    const h = await hashPassword("password123");
    expect(h).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword("password123", h)).toBe(true);
    expect(validateSignup("a@x.com", "a".repeat(73)).ok).toBe(false);
    expect(validateSignup("a@x.com", "a".repeat(72)).ok).toBe(true);
  });
  test("申请提交与查询入口也规范化邮箱（防大小写绕过限流/漏关联）", () => {
    const apps = read("src/actions/applications.ts");
    expect(apps).toContain("normalizeEmail(data.email)");
    expect(apps).toContain("normalizeEmail(email)");
  });
  test("登录用户不存在时也跑哑比对（防时序枚举）", () => {
    const src = read("src/lib/auth.ts");
    expect(src).toContain("DUMMY_HASH");
    expect(src).toContain("verifyPassword(password, DUMMY_HASH)");
  });
  test("JSON-LD 输出转义 </script>", () => {
    const out = jsonLdString("Article", { headline: "x</script><script>alert(1)" });
    expect(out).not.toContain("</script>");
    expect(out).toContain("\\u003c/script>");
    expect(read("src/app/layout.tsx")).toContain("jsonLdString(");
  });
  test("上传魔数校验：按文件头判类型，与声明不符为 null", () => {
    expect(sniffImageExt(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(sniffImageExt(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(sniffImageExt(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("webp");
    expect(sniffImageExt(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull();
    expect(sniffImageExt(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBeNull();
    expect(read("src/lib/uploads.ts")).toContain("sniffImageExt(buf)");
    expect(read("src/lib/carousel.ts")).toContain("sniffImageExt(");
  });
});

describe("第二批：性能与结构", () => {
  test("feed 保持 force-dynamic（构建机连不上库，ISR 会在构建期预渲染失败/烘焙空 feed）；DB 故障抛错不返回空 feed", () => {
    const feed = read("src/app/feed/route.ts");
    expect(feed).toContain('export const dynamic = "force-dynamic"');
    expect(feed).toContain("throw e;");
  });
  test("首页公告合并为 1 条查询后按分类拆分", () => {
    const home = read("src/lib/home.ts");
    expect(home.match(/db\.announcement\.findMany/g)?.length).toBe(1);
    expect(home).toContain("新闻公告");
    expect(home).toContain("最新政策");
  });
  test("死代码已删：ui/button 与 lib/audit 不再存在", () => {
    expect(existsSync(path.join(root, "src/components/ui/button.tsx"))).toBe(false);
    expect(existsSync(path.join(root, "src/lib/audit.ts"))).toBe(false);
  });
  test("canSubmitApplication 去掉未用参数；seed-parse 冗余三元已简", () => {
    expect(read("src/lib/apply.ts")).toContain("canSubmitApplication(submissionsInLastHour: number)");
    expect(read("src/lib/apply.ts")).not.toContain("_now");
    expect(read("src/lib/seed-parse.ts")).not.toContain("? followerRaw : followerRaw || null");
  });
  test("schema 补索引：Application email/userId、AuditLog action+createdAt", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("@@index([email])");
    expect(schema).toContain("@@index([userId])");
    expect(schema).toContain("@@index([action, createdAt])");
  });
  test("审核状态原子守卫：review 与 verification 都用带 status 条件的 updateMany", () => {
    const review = read("src/lib/review.ts");
    expect(review).toContain("application.updateMany");
    expect(review).toContain("status: app.status");
    const ver = read("src/actions/verification.ts");
    expect(ver).toContain("verification.updateMany");
    expect(ver).toContain('status: "pending"');
  });
  test("详情页查询失败记日志并抛错（不再伪装 404），首页失败记日志", () => {
    for (const f of ["src/app/announcements/[id]/page.tsx", "src/app/courses/[id]/page.tsx", "src/app/recruits/[id]/page.tsx"]) {
      expect(read(f)).toContain("console.error");
      expect(read(f)).not.toContain(".catch(() => null)");
    }
    expect(read("src/app/page.tsx")).toContain("console.error");
  });
});

describe("第二批：无障碍与排版", () => {
  test("导航当前页 aria-current，公告 tabs 支持左右方向键", () => {
    expect(read("src/components/site-nav.tsx")).toContain('aria-current={active ? "page" : undefined}');
    const tabs = read("src/components/announcement-tabs.tsx");
    expect(tabs).toContain("ArrowRight");
    expect(tabs).toContain("ArrowLeft");
  });
  test("轮播焦点暂停 + 减少动态偏好时不自动播放", () => {
    const c = read("src/components/hero-carousel.tsx");
    expect(c).toContain("onFocus=");
    expect(c).toContain("onBlur=");
    expect(c).toContain("prefers-reduced-motion");
    expect(read("src/app/globals.css")).toContain("@media (prefers-reduced-motion: reduce)");
  });
  test("≤560px 不再隐藏岗位人数与课程附加信息（改整行换行）", () => {
    const css = read("src/app/globals.css");
    expect(css).not.toMatch(/max-width:560px\)\{[^}]*\.job \.ext\{display:none;/);
    expect(css).not.toMatch(/max-width:560px\)\{[^}]*\.lesson \.ext\{display:none;/);
    expect(css).toContain(".job .ext{flex-basis:100%;");
    expect(css).toContain(".lesson .ext{flex-basis:100%;");
  });
  test("贴纸走 picture + 移动端空源（不下载原图）", () => {
    const hero = read("src/components/page-hero.tsx");
    expect(hero).toContain("<picture>");
    expect(hero).toContain('media="(max-width: 760px)"');
    expect(hero).toContain("page-hero-sticker");
  });
  test("标题层级：列表页卡片 h2、表单页 h1", () => {
    expect(read("src/app/jobs/page.tsx")).toContain("<h2>");
    expect(read("src/app/courses/page.tsx")).toContain("<h2>");
    expect(read("src/app/creators/page.tsx")).toContain("<h2>");
    expect(read("src/app/recruits/page.tsx")).toContain("<h2>");
    expect(read("src/components/talent-card.tsx")).toContain("headingLevel");
    expect(read("src/app/influencers/page.tsx")).toContain('headingLevel={2}');
    for (const f of ["src/app/auth/signin/page.tsx", "src/app/auth/signup/page.tsx", "src/app/apply/page.tsx", "src/app/apply/takedown/page.tsx"]) {
      expect(read(f)).toContain("<h1>");
    }
    const css = read("src/app/globals.css");
    expect(css).toContain(".form-card h2,.form-card h1{");
    expect(css).toContain(".talent-card h2");
  });
  test("表单错误块 role=alert 播报（登录/注册的 .form-err）", () => {
    expect(read("src/app/auth/signin/page.tsx")).toContain('role="alert"');
    expect(read("src/app/auth/signup/page.tsx")).toContain('role="alert"');
  });
});
