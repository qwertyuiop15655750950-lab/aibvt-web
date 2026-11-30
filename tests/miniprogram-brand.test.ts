import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const mini = join(process.cwd(), "miniprogram");

describe("小程序首页双品牌", () => {
  test("首页顶部居中展示红薯商书院与第一校长原始 Logo", () => {
    const wxml = readFileSync(join(mini, "pages/index/index.wxml"), "utf8");
    const wxss = readFileSync(join(mini, "pages/index/index.wxss"), "utf8");

    expect(wxml).toContain('src="/assets/brand-hongshu.png"');
    expect(wxml).toContain('src="/assets/brand-headmaster.jpg"');
    expect(wxml).toContain('class="brand-dual-logos"');
    expect(wxss).toContain(".brand-dual-logos{position:absolute;left:50%");
    expect(wxss).toContain("transform:translateX(-50%)");
  });
});
