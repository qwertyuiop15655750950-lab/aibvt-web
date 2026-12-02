import { expect, test } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import sidebar from "../src/design/stitch-admin/sidebar.json";
test("13页原始Stitch源文件完整保留，不混入预览提示或旧后台结构", () => {
  const files = readdirSync("src/design/stitch-admin").filter((f) => f.endsWith(".html"));
  expect(files).toHaveLength(13);
  for (const file of files) {
    const text = readFileSync(`src/design/stitch-admin/${file}`, "utf8");
    expect(text).toContain('id="tailwind-config"');
    expect(text).not.toContain("本地设计验收");
  }
});
test("正式导航使用应用路由，没有演示HTML地址与虚构通知数字", () => {
  expect(sidebar).not.toContain(".html");
  expect(sidebar).not.toMatch(/>\s*\d+\s*<\/span>/);
  for (const link of sidebar.matchAll(/href="([^"]+)"/g)) expect(link[1]).toMatch(/^\/admin/);
});
test("框架样式直接使用Stitch编译token并隔离于前台", () => {
  const css = readFileSync("src/app/admin/stitch-tokens.css", "utf8");
  expect(css).toContain(".stitch-admin");
  expect(css).toContain("rgb(191 0 41/");
  expect(readFileSync("src/app/admin/layout.tsx", "utf8")).toContain('requireRole("admin")');
});
test("上传页保留原稿关键布局但不提供伪造成功的演示开关", () => {
  const original = readFileSync("src/design/stitch-admin/13.html", "utf8");
  const actual = readFileSync("src/app/admin/videos/video-picker.tsx", "utf8");
  for (const token of [
    "min-h-[340px]",
    "p-gutter-xl",
    "md:col-span-5",
    "md:col-span-7",
    "panel-uploading",
    "panel-success",
  ]) {
    expect(original).toContain(token);
    expect(actual).toContain(token);
  }
  expect(actual).not.toContain("setUploadState");
  expect(actual).toContain("request.status === 201 && body.code === 0");
  expect(actual).toContain("request.send(file)");
  expect(actual).toContain('href="/admin/video-library"');
  expect(readFileSync("src/app/admin/video-library/page.tsx", "utf8")).toContain(
    "db.auditLog.findMany",
  );
});
