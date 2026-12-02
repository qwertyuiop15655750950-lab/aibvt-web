import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { canSubmitApplication, validateApplication } from "../src/lib/apply";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 8 application form & takedown", () => {
  // 2026-11-12 起申请表新增必选达人标签，完整提交须带 tags（标签规则本身见 influencer-tags.test.ts）。
  test("contact is required", () => {
    expect(
      validateApplication({ city: "无锡", track: "meiye", contact: "", tags: ["note"] }).ok,
    ).toBe(false);
    expect(
      validateApplication({ city: "无锡", track: "meiye", contact: "13800000000", tags: ["note"] })
        .ok,
    ).toBe(true);
  });
  test("email optional but must be valid when given", () => {
    expect(
      validateApplication({
        city: "无锡",
        track: "meiye",
        contact: "13800000000",
        email: "bad",
        tags: ["note"],
      }).ok,
    ).toBe(false);
    expect(
      validateApplication({
        city: "无锡",
        track: "meiye",
        contact: "13800000000",
        email: "a@b.com",
        tags: ["note"],
      }).ok,
    ).toBe(true);
  });
  test("rate limit: max 3 submissions per email per hour", () => {
    const now = Date.now();
    expect(canSubmitApplication(2)).toBe(true);
    expect(canSubmitApplication(3)).toBe(false);
  });
  test("apply page recruit dropdown only lists open/closing_soon (source check)", () => {
    const src = read("src/app/apply/page.tsx");
    expect(src).toContain("closing_soon");
    expect(src).toContain("open");
    expect(src).not.toContain('status: "full"');
  });
  test("guest application can be linked later by email (source check)", () => {
    expect(read("src/actions/applications.ts")).toContain("email");
    expect(read("src/actions/applications.ts")).toContain("userId");
  });
  test("findApplicationsByEmail requires login and own email (P0-6)", () => {
    const src = read("src/actions/applications.ts");
    expect(src).toContain("请先登录再查询申请进度");
    expect(src).toContain("只能查询自己的申请");
  });
  test("signup links guest applications by email; my-applications page exists (P1-9)", () => {
    expect(read("src/actions/auth.ts")).toContain("updateMany");
    expect(read("src/actions/auth.ts")).toContain("userId: null");
    expect(read("src/app/my-applications/page.tsx")).toContain("userId");
    expect(read("src/app/apply/page.tsx")).toContain("/my-applications");
  });
  test("申请与下架分属两个页面（2026-11-10 用户定：拆分）", () => {
    // /apply 只剩申请成为达人，不再含下架表单
    const apply = read("src/app/apply/page.tsx");
    expect(apply).not.toContain("submitTakedown");
    expect(apply).not.toContain("申请下架内容");
    expect(apply).not.toContain('id="takedown"');
    // 下架独占 /apply/takedown，含表单与提交成功态
    const td = read("src/app/apply/takedown/page.tsx");
    expect(td).toContain("申请下架内容");
    expect(td).toContain("submitTakedown");
    expect(td).toContain("下架申请已提交");
    // 提交后跳新页，入口与后台备注同步改
    expect(read("src/actions/takedown.ts")).toContain('redirect("/apply/takedown?takedown=1")');
    const creators = read("src/app/creators/page.tsx");
    expect(creators).toContain("/apply/takedown");
    expect(creators).not.toContain("/apply#takedown");
    expect(read("src/app/admin/takedowns/page.tsx")).toContain("/apply/takedown");
    expect(read("src/app/sitemap.ts")).toContain("/apply/takedown");
  });
  test("takedown action does not expose submitter info", () => {
    const src = read("src/actions/takedown.ts");
    expect(src).toContain("requestTakedown");
    expect(src).not.toContain("console.log");
  });
});
