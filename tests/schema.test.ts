import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = path.resolve(__dirname, "..");
const schema = () => readFileSync(path.join(root, "prisma/schema.prisma"), "utf-8");

describe("Task 2 Prisma schema", () => {
  test("contains all 11 models", () => {
    const s = schema();
    for (const m of [
      "User",
      "Announcement",
      "Category",
      "Course",
      "Lesson",
      "Creator",
      "Influencer",
      "Application",
      "Job",
      "Recruit",
      "AuditLog",
    ]) {
      expect(s).toContain(`model ${m} {`);
    }
  });
  test("does not contain excluded tables", () => {
    const s = schema();
    expect(s).not.toMatch(/model Favorite/);
    expect(s).not.toMatch(/model Comment/);
    expect(s).not.toMatch(/model Progress/);
  });
  test("Application has nullable recruitId", () => {
    expect(schema()).toMatch(/model Application \{[\s\S]*?recruitId\s+String\?/);
  });
  test("Application has slotCategory for review-time slot choice (P0-7)", () => {
    const s = schema();
    expect(s).toMatch(/model Application \{[\s\S]*?slotCategory\s+SlotCategory\?/);
    expect(s).toContain("enum SlotCategory");
  });
  test("Recruit has 8 count fields", () => {
    const s = schema();
    for (const f of [
      "needCamera",
      "gotCamera",
      "needLive",
      "gotLive",
      "needNote",
      "gotNote",
      "needAmateur",
      "gotAmateur",
    ]) {
      expect(s).toContain(f);
    }
  });
  test("searchVector migration exists", () => {
    const migDir = path.join(root, "prisma/migrations");
    expect(existsSync(migDir)).toBe(true);
    const { readdirSync } = require("node:fs");
    const sql = readdirSync(migDir, { recursive: true }) as string[];
    const migrationFiles = sql.filter((f) => f.endsWith("migration.sql"));
    expect(migrationFiles.length).toBeGreaterThan(0);
    const combined = migrationFiles
      .map((f) => readFileSync(path.join(migDir, f), "utf-8"))
      .join("\n");
    expect(combined).toContain("searchVector");
    expect(combined).toContain("to_tsvector");
    expect(combined).toMatch(/GIN|gin/i);
  });
  test("db singleton exists", () => {
    expect(readFileSync(path.join(root, "src/lib/db.ts"), "utf-8")).toContain("globalThis");
  });
});
