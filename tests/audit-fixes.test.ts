// 全站审查修复（2026-11-17，Impeccable 前端审 + Addy 代码审的 Critical/Required/P1）：
// 1) deleteContent 类型白名单（Critical：普通 admin 可越权删 user/auditLog）
// 2) 审核通过改 upsert（Required：已在库达人 P2002 致审核永远失败）
// 3) 下架申请长度上限（Required：免登录无限刷）
// 4) nginx：server 级 20m 上传上限 + 开发中 503 挡板 + /api/v1 CORS（2026-11-18 接手补充）
// 5) 表单 label 与控件程序化关联（P1 无障碍）
// 6) 小字红/灰对比度到达 AA（P1）：小字红改 --red-dark、元信息灰改 --gray
// 7) 达人标签圆点加 sr-only 文本、轮播圆点热区 ≥24px（P1）
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const admin = read("src/actions/admin.ts");
const review = read("src/lib/review.ts");
const takedown = read("src/actions/takedown.ts");
const nginx = read("deploy/nginx-aibvt-site.conf");
const css = read("src/app/globals.css");

describe("审查修复：安全与正确性（Critical/Required）", () => {
  test("deleteContent 先过 TYPE_PATHS 白名单再查模型", () => {
    const guard = admin.indexOf("type in TYPE_PATHS");
    const lookup = admin.indexOf("Record<string, { delete:");
    expect(guard).toBeGreaterThan(-1);
    expect(lookup).toBeGreaterThan(guard);
  });

  test("审核通过使用 skipDuplicates，不覆盖既有达人或因并发重复留下半份存证", () => {
    expect(review).toContain("influencer.createMany");
    expect(review).toContain("skipDuplicates: true");
    expect(review).toContain("if (!staged.count) return needsInfo");
    expect(review).not.toContain("tx.influencer.create(");
  });

  test("下架申请有长度上限（原因 500、联系方式 100、对象 100、类型 30）", () => {
    expect(takedown).toContain("length > 500");
    expect(takedown).toContain("length > 100");
    expect(takedown).toContain("length > 30");
  });

  test("nginx：server 级 20m + 开发中 503 挡板 + /api/v1 CORS + 暴露路径限流", () => {
    // server 级 20m（不是某个 location），补资料/后台传图不被默认 1m 拦成 413
    expect(nginx).toMatch(/server \{[^}]*?client_max_body_size 20m;/s);
    // 开发中挡板：白名单放行（登录/后台/接口/静态资源），其余 503 noindex
    expect(nginx).toContain("location = /auth/signin");
    expect(nginx).toContain("location /admin");
    expect(nginx).toContain("location /api/v1/");
    expect(nginx).toContain("return 503");
    expect(nginx).toContain("noindex");
    // 仍暴露的接口保留限流：登录接口 aibvt_auth、小程序接口 aibvt_apply
    expect(nginx).toContain("zone=aibvt_auth");
    expect(nginx).toContain("zone=aibvt_apply");
    // 小程序/App 跨域放行
    expect(nginx).toContain("Access-Control-Allow-Origin");
  });
});

describe("审查修复：无障碍（P1）", () => {
  test("登录回跳拒绝协议相对外站地址", () => {
    expect(read("src/app/auth/signin/page.tsx")).toContain('!callback.startsWith("//")');
  });

  test("表单 label 与控件 htmlFor/id 关联（登录/注册/申请/下架/补资料）", () => {
    const signin = read("src/app/auth/signin/page.tsx");
    expect(signin).toContain('htmlFor="email"');
    expect(signin).toContain('id="email"');
    expect(signin).toContain('htmlFor="password"');
    const signup = read("src/app/auth/signup/page.tsx");
    for (const f of ["email", "password", "realName", "phone", "idCardNo"]) {
      expect(signup).toContain(`htmlFor="${f}"`);
      expect(signup).toContain(`id="${f}"`);
    }
    const apply = read("src/app/apply/page.tsx");
    for (const f of ["contact", "city", "track", "accountUrl", "bio"]) {
      expect(apply).toContain(`htmlFor="${f}"`);
    }
    const tk = read("src/app/apply/takedown/page.tsx");
    for (const f of ["targetType", "targetId", "reason", "contact"]) {
      expect(tk).toContain(`htmlFor="${f}"`);
    }
    const resubmit = read("src/app/auth/verify-pending/resubmit-form.tsx");
    expect(resubmit).toContain('htmlFor="realName"');
    expect(resubmit).toContain('id="idCardNo"');
  });

  test("小字红改 --red-dark、白字红底按钮加深（AA 4.5:1）", () => {
    expect(css).toMatch(/\.tag\{[^}]*color:var\(--red-dark\)/);
    expect(css).toMatch(/\.talent-card \.src-line\{[^}]*color:var\(--red-dark\)/);
    expect(css).toMatch(/\.job-pay \.pay-h\{[^}]*color:var\(--red-dark\)/);
    expect(css).toMatch(/\.job-payline\{[^}]*color:var\(--red-dark\)/);
    expect(css).toMatch(/\.submit\{[^}]*background:var\(--red-dark\)/);
    expect(css).toMatch(/\.nav-cta\{[^}]*background:var\(--red-dark\)/);
    expect(css).toMatch(/\.chip\.active\{background:var\(--red-dark\)/);
    expect(css).toMatch(/\.rc-apply\{[^}]*background:var\(--red-dark\)/);
  });

  test("元信息灰字改 --gray（5.33:1），页脚 neutral-400 改 500", () => {
    expect(css).toMatch(/\.hot-row \.hot-meta\{[^}]*color:var\(--gray\)[;}]/);
    expect(css).toMatch(/\.n-src\{[^}]*color:var\(--gray\)[;}]/);
    expect(css).toMatch(/\.rc-date\{[^}]*color:var\(--gray\)[;}]/);
    const layout = read("src/app/layout.tsx");
    expect(layout).not.toContain("text-neutral-400");
    expect(layout).toContain("text-neutral-500");
  });

  test("达人卡标签有 sr-only 文本汇总，轮播圆点热区 24px", () => {
    const card = read("src/components/talent-card.tsx");
    expect(card).toContain("sr-only");
    expect(card).toContain("达人标签");
    expect(css).toMatch(/\.sr-only\{position:absolute;width:1px;height:1px;/);
    expect(css).toMatch(/\.hero-carousel \.hc-dot\{width:24px;height:24px;/);
    expect(css).toContain(".hc-dot::before");
  });
});
