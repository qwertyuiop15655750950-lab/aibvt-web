import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const read = (name: string) => readFileSync(join(process.cwd(), "miniprogram/pages/recruits", name), "utf8");

describe("小程序招募岗位交互", () => {
  test("页签和四类筛选均绑定事件，列表由接口数据渲染", () => {
    const wxml = read("recruits.wxml");
    const js = read("recruits.js");
    expect(wxml.match(/bindtap="tab"/g)).toHaveLength(2);
    expect(wxml.match(/bindchange="chooseFilter"/g)).toHaveLength(4);
    expect(wxml).toContain('wx:for="{{visibleItems}}"');
    expect(wxml).not.toMatch(/<[^>]+wx:else[^>]+wx:for|<[^>]+wx:for[^>]+wx:else/);
    expect(wxml).toContain('bindtap="detail"');
    for (const handler of ["tab(e)", "chooseFilter(e)", "resetFilters()", "applyFilters()"])
      expect(js).toContain(handler);
  });
});
