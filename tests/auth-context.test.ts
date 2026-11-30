import { afterEach, describe, expect, test } from "vitest";
import { bearerFromHeaders, getAuthContext, signJwt, verifyJwt } from "../src/lib/auth-context";

const SECRET = "test-secret-for-jwt";

describe("auth-context JWT", () => {
  test("sign then verify roundtrip preserves payload", () => {
    const token = signJwt({ sub: "u_1", role: "admin" }, SECRET, 3600);
    const p = verifyJwt(token, SECRET);
    expect(p?.sub).toBe("u_1");
    expect(p?.role).toBe("admin");
  });

  test("tampered signature is rejected", () => {
    const token = signJwt({ sub: "u_1" }, SECRET, 3600);
    const tampered = token.slice(0, -2) + (token.endsWith("a") ? "bb" : "aa");
    expect(verifyJwt(tampered, SECRET)).toBeNull();
  });

  test("wrong secret is rejected", () => {
    const token = signJwt({ sub: "u_1" }, SECRET, 3600);
    expect(verifyJwt(token, "another-secret")).toBeNull();
  });

  test("expired token is rejected", () => {
    const token = signJwt({ sub: "u_1" }, SECRET, -1);
    expect(verifyJwt(token, SECRET)).toBeNull();
  });

  test("malformed token is rejected", () => {
    expect(verifyJwt("not-a-jwt", SECRET)).toBeNull();
    expect(verifyJwt("", SECRET)).toBeNull();
  });
});

describe("auth-context bearer extraction", () => {
  test("parses Authorization bearer (case-insensitive)", () => {
    expect(bearerFromHeaders(new Headers({ Authorization: "Bearer abc.def.ghi" }))).toBe("abc.def.ghi");
    expect(bearerFromHeaders(new Headers({ authorization: "bearer x" }))).toBe("x");
    expect(bearerFromHeaders(new Headers())).toBeNull();
    expect(bearerFromHeaders(new Headers({ Authorization: "Basic y" }))).toBeNull();
  });
});

describe("auth-context resolution", () => {
  const prevSecret = process.env.NEXTAUTH_SECRET;
  const prevJwt = process.env.JWT_SECRET;

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.NEXTAUTH_SECRET; else process.env.NEXTAUTH_SECRET = prevSecret;
    if (prevJwt === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevJwt;
  });

  test("Bearer wins over session fallback", async () => {
    delete process.env.NEXTAUTH_SECRET;
    process.env.JWT_SECRET = SECRET;
    const token = signJwt({ sub: "u_bearer", role: "member" }, SECRET, 3600);
    let called = false;
    const ctx = await getAuthContext(new Headers({ Authorization: `Bearer ${token}` }), async () => {
      called = true;
      return { user: { id: "u_session", role: "admin" } };
    });
    expect(ctx).toEqual({ id: "u_bearer", role: "member" });
    expect(called).toBe(false);
  });

  test("invalid bearer does not fall back", async () => {
    process.env.JWT_SECRET = SECRET;
    let called = false;
    const ctx = await getAuthContext(new Headers({ Authorization: "Bearer bad.token.here" }), async () => {
      called = true;
      return { user: { id: "u_session", role: "admin" } };
    });
    expect(ctx).toBeNull();
    expect(called).toBe(false);
  });

  test("bearer without configured secret never falls back to a session", async () => {
    delete process.env.NEXTAUTH_SECRET;
    delete process.env.JWT_SECRET;
    let called = false;
    const ctx = await getAuthContext(new Headers({ Authorization: "Bearer invalid" }), async () => {
      called = true;
      return { user: { id: "session" } };
    });
    expect(ctx).toBeNull();
    expect(called).toBe(false);
  });

  test("no bearer falls back to session", async () => {
    const ctx = await getAuthContext(new Headers(), async () => ({ user: { id: "u_session", role: "super_admin" } }));
    expect(ctx).toEqual({ id: "u_session", role: "super_admin" });
  });

  test("no bearer and no session returns null", async () => {
    const ctx = await getAuthContext(new Headers(), async () => null);
    expect(ctx).toBeNull();
  });
});
