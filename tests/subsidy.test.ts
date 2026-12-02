import { describe, expect, test } from "vitest";
import { subsidyPerPerson, subsidyTotal } from "../src/lib/subsidy";

describe("培训补贴核算（总纲 6.5）", () => {
  test("等级证书基准：初 800 / 中 1200 / 高 1800 元", () => {
    expect(
      subsidyPerPerson({
        level: "junior",
        headcount: 1,
        isShortage: false,
        employmentTargetMet: false,
      }),
    ).toBe(80000);
    expect(
      subsidyPerPerson({
        level: "middle",
        headcount: 1,
        isShortage: false,
        employmentTargetMet: false,
      }),
    ).toBe(120000);
    expect(
      subsidyPerPerson({
        level: "senior",
        headcount: 1,
        isShortage: false,
        employmentTargetMet: false,
      }),
    ).toBe(180000);
  });

  test("紧缺型 +30%", () => {
    expect(
      subsidyPerPerson({
        level: "junior",
        headcount: 1,
        isShortage: true,
        employmentTargetMet: false,
      }),
    ).toBe(104000);
  });

  test("紧缺 + 就业达标：先 +30% 再 +20%", () => {
    // 800 × 1.3 = 1040 元；1040 × 1.2 = 1248 元
    expect(
      subsidyPerPerson({
        level: "junior",
        headcount: 1,
        isShortage: true,
        employmentTargetMet: true,
      }),
    ).toBe(124800);
  });

  test("人头总额 = 单人 × 人头数", () => {
    expect(
      subsidyTotal({
        level: "middle",
        headcount: 3,
        isShortage: false,
        employmentTargetMet: false,
      }),
    ).toBe(360000);
  });

  test("培训合格证书核定值须在 300–1000 元区间", () => {
    expect(() =>
      subsidyPerPerson({
        level: "pass",
        headcount: 1,
        isShortage: false,
        employmentTargetMet: false,
        passCertCents: 200000,
      }),
    ).toThrow();
    expect(
      subsidyPerPerson({
        level: "pass",
        headcount: 1,
        isShortage: false,
        employmentTargetMet: false,
        passCertCents: 80000,
      }),
    ).toBe(80000);
  });
});
