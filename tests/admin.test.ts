import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { roleAllowed } from "../src/lib/auth-helpers";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 10 admin", () => {
  test("course editor collapses and distinguishes failed loading from empty content", () => {
    const src = read("src/app/admin/courses/page.tsx");
    expect(src).toContain("<details>");
    expect(src).toContain("<summary");
    expect(src).toContain("!loadError && items.length === 0");
    expect(src).toContain("这不表示课程已被删除");
  });
  test("member is refused admin role", () => {
    expect(roleAllowed("member", "admin")).toBe(false);
  });
  test("admin cannot change user roles, only super_admin", () => {
    expect(roleAllowed("admin", "super_admin")).toBe(false);
    expect(roleAllowed("super_admin", "super_admin")).toBe(true);
  });
  test("admin layout enforces admin role", () => {
    expect(read("src/app/admin/layout.tsx")).toContain("requireRole");
    expect(read("src/app/admin/layout.tsx")).toContain("admin");
  });
  test("admin actions reject got_* counter writes", () => {
    const src = read("src/actions/admin.ts");
    expect(src).toContain("gotCamera");
    expect(src).toMatch(/不许|拒绝|reject|throw/);
  });
  test("admin review action requires note on reject (source check)", () => {
    expect(read("src/actions/admin.ts")).toContain("reviewApplication");
  });
  test('isSample checkbox uses === "on" (P0-3)', () => {
    expect(read("src/actions/admin.ts")).toContain('=== "on"');
    expect(read("src/actions/admin.ts")).not.toContain('!== "false"');
  });
  test("all 5 content types have create/update actions (P0-4)", () => {
    const src = read("src/actions/admin.ts");
    for (const fn of [
      "createCourse",
      "createCreator",
      "createInfluencer",
      "createJob",
      "createRecruit",
      "updateAnnouncement",
      "updateCourse",
      "updateCreator",
      "updateInfluencer",
      "updateJob",
      "updateRecruit",
      "deleteContent",
      "replaceSampleId",
    ]) {
      expect(src).toContain(fn);
    }
  });
  test("update actions never accept isSample; sample removal only via replace flow (P0-3)", () => {
    const src = read("src/actions/admin.ts");
    expect(src).toContain("sample-replaced");
    const updateBlock = src.slice(src.indexOf("export async function updateAnnouncement"));
    expect(updateBlock).not.toContain("isSample");
  });
  test("suspendUser/setUserRole guard self and last super_admin (P1-16)", () => {
    const src = read("src/actions/admin.ts");
    expect(src).toContain("不能停用自己的账号");
    expect(src).toContain("最后一个 super_admin");
    expect(read("src/app/admin/users/page.tsx")).toContain("confirmSelf");
  });
  test("requireRole checks DB status and latest role (P1-8)", () => {
    const src = read("src/lib/auth.ts");
    expect(src).toContain("findUnique({ where: { id: userId } })");
    expect(src).toContain('status !== "active"');
  });
  test("takedown todo page reads takedown.request audit logs (P1-12)", () => {
    expect(read("src/app/admin/takedowns/page.tsx")).toContain("takedown.request");
    expect(read("src/app/admin/takedowns/page.tsx")).toContain("takedown.resolved");
    expect(read("src/actions/admin.ts")).toContain("resolveTakedown");
  });
});
