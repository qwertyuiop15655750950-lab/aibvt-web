import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("P1-14 nginx rate limiting", () => {
  test("rate-limit conf exists and defines auth/apply zones", () => {
    const confPath = path.join(root, "deploy/nginx-aibvt-rate-limit.conf");
    expect(existsSync(confPath)).toBe(true);
    const conf = read("deploy/nginx-aibvt-rate-limit.conf");
    expect(conf).toContain("limit_req_zone");
    expect(conf).toContain("zone=aibvt_auth");
    expect(conf).toContain("zone=aibvt_apply");
    expect(conf).toContain("/api/auth/");
    expect(conf).toContain("/auth/signin");
    expect(conf).toContain("/auth/signup");
    expect(conf).toContain("/apply");
    expect(conf).toContain("429");
  });
  test("deploy.sh uploads the rate-limit conf and runs nginx -t", () => {
    const sh = read("deploy/deploy.sh");
    expect(sh).toContain("nginx-aibvt-rate-limit.conf");
    expect(sh).toContain("nginx -t");
  });
  test("部署排除公开上传目录并由服务用户持有签名目录", () => {
    const sh = read("deploy/deploy.sh");
    const publicSync = sh.split(/\r?\n/).find(line => line.startsWith("rsync ") && line.includes(" public/ "));
    const service = read("deploy/aibvt.service");
    expect(publicSync).toContain("--exclude='/uploads/'");
    expect(service).toContain("User=ubuntu");
    expect(service).toContain("ExecStart=/usr/local/bin/node ");
    expect(sh).toContain("-m 700 -o ubuntu -g ubuntu $REMOTE_DIR/public/uploads/contracts");
  });
  test("站点配置保留登录限流并拒绝直连签名文件", () => {
    const conf = read("deploy/nginx-aibvt-site.conf");
    expect(conf).toMatch(/location = \/auth\/signin\s*\{\s*limit_req zone=aibvt_auth/);
    expect(conf).toContain("location ~* ^/uploads/contracts(?:/|$) { return 404; }");
  });
  test("公开页保留元数据，达人库实时检查协议状态，其余页面保留 ISR (P1-10/P1-11)", () => {
    const routes = [
      "src/app/announcements/page.tsx",
      "src/app/announcements/[id]/page.tsx",
      "src/app/courses/page.tsx",
      "src/app/courses/[id]/page.tsx",
      "src/app/creators/page.tsx",
      "src/app/influencers/page.tsx",
      "src/app/jobs/page.tsx",
      "src/app/recruits/page.tsx",
      "src/app/recruits/[id]/page.tsx",
      "src/app/apply/page.tsx",
      "src/app/my-applications/page.tsx",
    ];
    for (const r of routes) {
      const src = read(r);
      expect(src, r).toContain("generateMetadata");
      expect(src, r).toContain("pageMeta");
    }
    for (const r of routes.filter((x) => !x.includes("apply") && !x.includes("my-applications"))) {
      const src = read(r);
      if (r === "src/app/influencers/page.tsx") {
        expect(src, r).toContain('dynamic = "force-dynamic"');
      } else {
        expect(src, r).toContain("revalidate = 3600");
        expect(src, r).not.toContain("force-dynamic");
      }
    }
  });
  test("detail pages filter by published status (P0-5)", () => {
    expect(read("src/app/announcements/[id]/page.tsx")).toContain('status: "published"');
    expect(read("src/app/courses/[id]/page.tsx")).toContain('status: "published"');
    expect(read("src/app/recruits/[id]/page.tsx")).toContain("closing_soon");
    expect(read("src/app/recruits/[id]/page.tsx")).toContain("notFound()");
  });
});
