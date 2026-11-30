import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { jsonLd } from "../src/lib/seo";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 9 SEO kit & security headers", () => {
  test("sitemap/robots/feed routes exist", () => {
    expect(read("src/app/sitemap.ts")).toContain("Sitemap");
    expect(read("src/app/robots.ts")).toContain("robots");
    expect(read("src/app/feed/route.ts")).toContain("rss");
  });
  test("feed takes latest 20 announcements", () => {
    expect(read("src/app/feed/route.ts")).toContain("take: 20");
    expect(read("src/app/feed/route.ts")).toContain("【示例】");
  });
  test("security headers in next.config.ts", () => {
    const src = read("next.config.ts");
    for (const h of ["Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Content-Security-Policy"]) {
      expect(src).toContain(h);
    }
  });
  test("layout injects Organization JSON-LD and sr-only footer keywords", () => {
    const src = read("src/app/layout.tsx");
    expect(src).toContain("Organization");
    expect(src).toContain("sr-only");
  });
  test("every route file has at most one h1", () => {
    const { readdirSync, statSync } = require("node:fs");
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((f: string) => {
        const p = path.join(d, f);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    for (const f of walk(path.join(root, "src/app")).filter((f) => f.endsWith("page.tsx"))) {
      const src = readFileSync(f, "utf-8");
      const n = (src.match(/<h1[\s>]/g) || []).length;
      expect(n).toBeLessThanOrEqual(1);
    }
  });
  test("jsonLd Organization type", () => {
    expect(jsonLd("Organization", {} )["@type"]).toBe("Organization");
  });
});
