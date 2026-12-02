// 招聘卡片加信息（2026-11-17 用户定，方案 A）：卡片显示 地点（省份·城市）· 用工类型 · 经验，
// 右上角两行薪资：时薪（红粗）+ 月薪（灰字红数）。6 个岗位统一格式，后台可填。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const schema = read("prisma/schema.prisma");
const home = read("src/app/page.tsx");
const jobsPage = read("src/app/jobs/page.tsx");
const css = read("src/app/globals.css");
const adminJobs = read("src/app/admin/jobs/page.tsx");
const adminActions = read("src/actions/admin.ts");
const seed = read("prisma/seed.ts");

describe("岗位卡片：地点/类型/经验 + 时薪月薪（方案 A）", () => {
  test("Job 模型有 5 个新字段", () => {
    expect(schema).toMatch(/location\s+String\s+@default\(""\)/);
    expect(schema).toMatch(/jobType\s+String\s+@default\(""\)/);
    expect(schema).toMatch(/experience\s+String\s+@default\(""\)/);
    expect(schema).toMatch(/hourlyPay\s+Int\?/);
    expect(schema).toMatch(/monthlyPay\s+Int\?/);
  });

  test("首页卡片：右上薪资块（时薪红粗、月薪灰字红数）+ 第三行地点·类型·经验", () => {
    expect(home).toContain("job-pay");
    expect(home).toContain("pay-h");
    expect(home).toContain("pay-m");
    expect(home).toContain("元/小时");
    expect(home).toContain("月薪");
    expect(home).toContain("[j.location, j.jobType, j.experience].filter(Boolean).join(");
    expect(css).toMatch(/\.job-pay\{display:flex;flex-direction:column;align-items:flex-end;/);
    expect(css).toMatch(
      /\.job-pay \.pay-h\{color:var\(--red-dark\);font-weight:700;font-size:16\.5px;\}/,
    ); // 2026-11-17 审查修复：薪资红加深 --red-dark 达 AA
    expect(css).toMatch(/\.job-pay \.pay-m\{font-size:12\.5px;color:var\(--gray\);/);
    expect(css).toMatch(/\.job-pay \.pay-m b\{color:var\(--red-dark\);font-weight:600;\}/);
  });

  test("/jobs 列表同样显示地点行与薪资行", () => {
    expect(jobsPage).toContain("[j.location, j.jobType, j.experience].filter(Boolean).join(");
    expect(jobsPage).toContain("job-payline");
    expect(jobsPage).toContain("元/小时");
    expect(css).toMatch(
      /\.job-payline\{color:var\(--red-dark\);font-weight:600;font-size:13\.5px;/,
    );
  });

  test("后台岗位表单可填 5 个新字段，动作层解析", () => {
    for (const name of ["location", "jobType", "experience", "hourlyPay", "monthlyPay"]) {
      expect(adminJobs).toContain(`name="${name}"`);
      expect(adminActions).toContain(`get("${name}")`);
    }
  });

  test("种子 6 个岗位都配了地点与薪资", () => {
    for (const t of [
      "课程助教岗",
      "直播运营岗",
      "活动执行岗",
      "短视频剪辑岗",
      "校园大使岗",
      "内容运营岗",
    ]) {
      expect(seed).toContain(t);
    }
    expect(seed).toContain('location: "江苏 · 无锡"');
    expect(seed.replace(/\s+/g, " ")).toContain("hourlyPay: 30, monthlyPay: 2600");
    expect(seed.replace(/\s+/g, " ")).toContain("hourlyPay: 35, monthlyPay: 3000");
    expect(seed.replace(/\s+/g, " ")).toContain("hourlyPay: 25, monthlyPay: 2000");
  });
});
