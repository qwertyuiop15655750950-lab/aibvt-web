import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { buildSearchQuery } from "../src/lib/search";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 6 announcements & courses", () => {
  test("search uses tsvector, not LIKE full scan", () => {
    const q = buildSearchQuery("小红书 规则");
    expect(q.sql).toContain("searchVector");
    expect(q.sql).toContain("to_tsquery");
    expect(q.sql).not.toContain("LIKE");
    expect(q.params[0]).toBe("小红书:* & 规则:*");
  });
  test("announcement detail renders internal-interpretation block labelled", () => {
    expect(read("src/app/announcements/[id]/page.tsx")).toContain("内部解读，非官方原文");
  });
  test("external course detail button links to original platform in new tab", () => {
    const src = read("src/app/courses/[id]/page.tsx");
    expect(src).toContain("target=\"_blank\"");
    expect(src).toContain("sourceUrl");
  });
  test("lists paginate 20 per page", () => {
    expect(read("src/app/announcements/page.tsx")).toContain("take: 20");
    expect(read("src/app/courses/page.tsx")).toContain("take: 20");
  });
  test("mini program exposes published course and announcement detail pages", () => {
    expect(read("src/app/api/v1/courses/[id]/route.ts")).toContain('status: "published"');
    expect(read("src/app/api/v1/announcements/[id]/route.ts")).toContain('status: "published"');
    expect(read("miniprogram/app.json")).toContain("pages/course-detail/course-detail");
    expect(read("miniprogram/app.json")).toContain("pages/announcement-detail/announcement-detail");
  });
  test("home header reserves the native WeChat capsule area", () => {
    const wxml = read("miniprogram/pages/index/index.wxml");
    expect(wxml).toContain("padding-top:{{navTop}}px");
    expect(wxml).toContain("padding-right:{{navReserve}}px");
    expect(read("miniprogram/pages/index/index.js")).toContain("getMenuButtonBoundingClientRect");
    const mine = read("miniprogram/pages/mine/mine.wxml");
    expect(mine).toContain("padding-top:{{navTop}}px");
    expect(mine).toContain("justify-content:center");
  });
  test("mine uses native WeChat phone authorization and existing mini-login API", () => {
    expect(read("miniprogram/pages/mine/mine.wxml")).toContain('open-type="getPhoneNumber"');
    expect(read("miniprogram/pages/mine/mine.js")).toContain("auth.wechat(phoneCode)");
    expect(read("src/app/api/v1/auth/wechat/mini-login/route.ts")).toContain("exchangeLoginCode");
    expect(read("src/app/api/v1/auth/wechat/mini-login/route.ts")).toContain("exchangePhoneCode");
  });
});
