// 注册页全改（2026-11-10 用户定，ui-ux-pro-max 分析）：选项改选择卡片、表单分组、身份证数字键盘、报错就近显示。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
import { createElement } from "react";
import SignUpPage from "../src/app/auth/signup/page";

// vitest node 环境下 JSX 按 classic 运行时编译，组件文件本身不 import React，
// SSR 渲染前把 React 注入全局（仅测试环境，生产代码不动）。
(globalThis as { React?: typeof React }).React = React;

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("注册页：会员类型改选择卡片", () => {
  test("SSR 首屏渲染两张选择卡片，不再是红色提交按钮样式", () => {
    const html = renderToStaticMarkup(createElement(SignUpPage));
    expect(html).toContain("商家会员");
    expect(html).toContain("达人会员");
    expect(html).toContain("type-card");
    expect(html).toContain("tc-radio");
    expect(html).not.toContain('class="submit"');
  });
  test("type-card 是白底卡片样式：边框 + 14px 圆角，悬停红边", () => {
    const css = read("src/app/globals.css");
    const m = css.match(/\.type-card\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("background:var(--bg)");
    expect(m![1]).toContain("border:1px solid var(--line)");
    expect(m![1]).toContain("border-radius:14px");
    expect(css).toContain(".type-card:hover");
    expect(css.slice(css.indexOf(".type-card:hover"), css.indexOf(".type-card:hover") + 80)).toContain("border-color:var(--red)");
  });
});

describe("注册页：表单分组 + 数字键盘 + 报错就近", () => {
  test("表单分三组加小标题", () => {
    const src = read("src/app/auth/signup/page.tsx");
    for (const g of ["账号信息", "实名信息", "证件上传"]) expect(src).toContain(g);
    expect(src).toContain("form-sec");
    expect(read("src/app/globals.css")).toContain(".form-sec");
  });
  test("身份证号调数字键盘", () => {
    const src = read("src/app/auth/signup/page.tsx");
    expect(src).toContain('name="idCardNo" required inputMode="numeric"');
  });
  test("报错按关键词挂到对应字段下，匹配不上才显示在表单底部", () => {
    const src = read("src/app/auth/signup/page.tsx");
    expect(src).toContain('msg.includes("邮箱")');
    expect(src).toContain('msg.includes("密码")');
    expect(src).toContain('errFor("email")');
    expect(src).toContain('errFor("password")');
  });
});
