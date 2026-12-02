import { describe, expect, test } from "vitest";
import { scholarshipAmount, scholarshipEligible } from "../src/lib/scholarship";

describe("爆款榜助学金（总纲 6.4）", () => {
  test("名次金额：1/2/3 名与 4–10 名", () => {
    expect(scholarshipAmount(1)).toBe(100000);
    expect(scholarshipAmount(2)).toBe(50000);
    expect(scholarshipAmount(3)).toBe(30000);
    expect(scholarshipAmount(4)).toBe(10000);
    expect(scholarshipAmount(10)).toBe(10000);
    expect(scholarshipAmount(11)).toBe(0);
    expect(() => scholarshipAmount(0)).toThrow();
  });

  test("资格：原创 + 发布满 30 天", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const ok = scholarshipEligible({
      isOriginal: true,
      publishedAt: new Date("2026-11-01T00:00:00Z"),
      now,
    });
    expect(ok.eligible).toBe(true);

    const nonOriginal = scholarshipEligible({
      isOriginal: false,
      publishedAt: new Date("2026-11-01T00:00:00Z"),
      now,
    });
    expect(nonOriginal.eligible).toBe(false);
    expect(nonOriginal.reasons).toContain("非原创笔记不参与助学金");

    const tooSoon = scholarshipEligible({
      isOriginal: true,
      publishedAt: new Date("2026-11-20T00:00:00Z"),
      now,
    });
    expect(tooSoon.eligible).toBe(false);
    expect(tooSoon.reasons).toContain("发布未满 30 天");
  });
});
