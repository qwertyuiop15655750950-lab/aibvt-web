import { expect, test } from "vitest";
import { assertPublicText, hasMoneyClaim } from "../src/lib/content-guard";

test("命中收益/佣金/金额表述", () => {
  for (const s of ["单条佣金 300 元", "月入过万", "分成 5 折", "报价 ¥99", "收入 2000"]) {
    expect(hasMoneyClaim(s), s).toBe(true);
  }
});

test("正常课程文案不误伤", () => {
  for (const s of [
    "小红书账号从 0 到 1",
    "选题与标题的 6 个模板",
    "看完就能发第一篇笔记",
    "课程共 3 章",
  ]) {
    expect(hasMoneyClaim(s), s).toBe(false);
  }
});

test("assertPublicText 抛错时带字段名", () => {
  expect(() => assertPublicText("课程简介", "佣金 100 元")).toThrow("课程简介");
  expect(() => assertPublicText("课程简介", "正常简介")).not.toThrow();
  expect(() => assertPublicText("课程简介", null)).not.toThrow();
});
