import { describe, expect, test } from "vitest";
import { hashPassword, roleAllowed, validateSignup, verifyPassword } from "../src/lib/auth-helpers";

describe("Task 3 auth", () => {
  test("rejects short password", () => {
    expect(validateSignup("a@b.com", "short").ok).toBe(false);
  });
  test("rejects bad email", () => {
    expect(validateSignup("not-an-email", "longenough1").ok).toBe(false);
  });
  test("accepts valid signup input", () => {
    expect(validateSignup("a@b.com", "longenough1").ok).toBe(true);
  });
  test("password hash is not plaintext and verifies", async () => {
    const hash = await hashPassword("longenough1");
    expect(hash).not.toBe("longenough1");
    expect(await verifyPassword("longenough1", hash)).toBe(true);
    expect(await verifyPassword("wrongpass1", hash)).toBe(false);
  });
  test("member cannot do admin actions, admin and super_admin can", () => {
    expect(roleAllowed("member", "admin")).toBe(false);
    expect(roleAllowed("admin", "admin")).toBe(true);
    expect(roleAllowed("super_admin", "admin")).toBe(true);
    expect(roleAllowed("admin", "super_admin")).toBe(false);
    expect(roleAllowed("super_admin", "super_admin")).toBe(true);
    expect(roleAllowed(null, "admin")).toBe(false);
  });
});
