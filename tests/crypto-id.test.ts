import { describe, expect, test, vi } from "vitest";
import { decryptIdCard, encryptIdCard, hashIdCard, maskIdCard } from "../src/lib/crypto-id";

const ID = "320201199001011234";
const KEY = "0123456789abcdef0123456789abcdef"; // 64 hex → 32 bytes

describe("crypto-id", () => {
  test("encrypt then decrypt roundtrip", () => {
    const token = encryptIdCard(ID, KEY);
    expect(token).not.toContain(ID);
    expect(decryptIdCard(token, KEY)).toBe(ID);
  });

  test("same plaintext yields different ciphertext (random IV)", () => {
    const a = encryptIdCard(ID, KEY);
    const b = encryptIdCard(ID, KEY);
    expect(a).not.toBe(b);
    expect(decryptIdCard(a, KEY)).toBe(ID);
    expect(decryptIdCard(b, KEY)).toBe(ID);
  });

  test("decrypt with wrong key throws", () => {
    const token = encryptIdCard(ID, KEY);
    const wrong = "ffffffffffffffffffffffffffffffff";
    expect(() => decryptIdCard(token, wrong)).toThrow();
  });

  test("hash is deterministic and salted", () => {
    const h1 = hashIdCard(ID, "salt-a");
    const h2 = hashIdCard(ID, "salt-a");
    const h3 = hashIdCard(ID, "salt-b");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  test("mask keeps first 4 and last 4, stars the middle", () => {
    expect(maskIdCard(ID)).toBe("3202**********1234");
    expect(maskIdCard("32020119")).toBe("3******9"); // 8 位 → 1 + 6 + 1
    expect(maskIdCard("1234")).toBe("1**4");
    expect(maskIdCard("12")).toBe("**");
  });

  test("生产环境未配置密钥时加密/哈希必须抛错（fail-closed）", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ID_CARD_ENCRYPTION_KEY", "");
    vi.stubEnv("ID_CARD_HASH_SALT", "");
    try {
      expect(() => encryptIdCard(ID)).toThrow(/ID_CARD_ENCRYPTION_KEY/);
      expect(() => hashIdCard(ID)).toThrow(/ID_CARD_HASH_SALT/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("生产环境显式传入密钥/盐时仍可用（不回退开发常量）", () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const token = encryptIdCard(ID, KEY);
      expect(decryptIdCard(token, KEY)).toBe(ID);
      expect(hashIdCard(ID, "prod-salt")).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
