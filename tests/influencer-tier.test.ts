import { describe, expect, test } from "vitest";
import { parseFanCount, tierById, tierOf } from "../src/lib/influencer-tier";

describe("达人分级（总纲 6.3）", () => {
  test("阈值落档符合粉丝区间", () => {
    expect(tierOf(0).id).toBe("amateur");
    expect(tierOf(999).id).toBe("amateur");
    expect(tierOf(1000).id).toBe("tail");
    expect(tierOf(4999).id).toBe("tail");
    expect(tierOf(5000).id).toBe("waist");
    expect(tierOf(19999).id).toBe("waist");
    expect(tierOf(20000).id).toBe("shoulder");
    expect(tierOf(99999).id).toBe("shoulder");
    expect(tierOf(100000).id).toBe("head");
    expect(tierOf(100000).name).toBe("头部达人");
  });

  test("非法粉丝数抛错（不静默降级）", () => {
    expect(() => tierOf(-1)).toThrow();
    expect(() => tierOf(1.5)).toThrow();
  });

  test("解析粉丝文本（与小程序 lists.js 口径一致）", () => {
    expect(parseFanCount("75.8万")).toBe(758000);
    expect(parseFanCount("12.3w")).toBe(123000);
    expect(parseFanCount("5000")).toBe(5000);
    expect(parseFanCount("2,500")).toBe(2500);
    expect(parseFanCount("1.2亿")).toBe(120000000);
    expect(parseFanCount("未公开")).toBeNull();
    expect(parseFanCount(null)).toBeNull();
  });

  test("tierById 回读", () => {
    expect(tierById("head")?.name).toBe("头部达人");
    expect(tierById("amateur")?.name).toBe("素人");
    expect(tierById("nope")).toBeNull();
  });
});
