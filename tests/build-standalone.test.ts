import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 1 scaffold", () => {
  test("next.config.ts contains output standalone", () => {
    expect(read("next.config.ts")).toMatch(/output:\s*['"]standalone['"]/);
  });
  test("homepage has exactly one h1", () => {
    const src = read("src/app/page.tsx");
    expect((src.match(/<h1[\s>]/g) || []).length).toBe(1);
  });
  test("globals.css disables tap highlight", () => {
    expect(read("src/app/globals.css")).toContain("-webkit-tap-highlight-color: transparent");
  });
  test("layout has disclaimer and nav links", () => {
    const src = read("src/app/layout.tsx");
    expect(src).toContain("本站非小红书官方网站，与小红书官方无关。");
    const nav = read("src/components/site-nav.tsx");
    for (const href of [
      "/announcements",
      "/courses",
      "/creators",
      "/influencers",
      "/jobs",
      "/recruits",
      "/apply",
    ]) {
      expect(nav).toContain(href);
    }
  });
  test("logos copied to public/logos (first-headmaster black only)", () => {
    expect(existsSync(path.join(root, "public/logos/first-headmaster-black.jpg"))).toBe(true);
    expect(existsSync(path.join(root, "public/logos/hongshu-business-school.png"))).toBe(true);
  });
});
