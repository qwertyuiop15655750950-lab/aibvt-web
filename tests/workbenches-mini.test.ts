import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

const require = createRequire(import.meta.url);
const http = require("../miniprogram/utils/request.js");

afterEach(() => vi.unstubAllGlobals());

test("四端模板没有示例人物、固定进度或模拟审核，并绑定真实 API", () => {
  const pages = ["teacher", "teacher-publish", "enterprise", "agent", "admin-lite"];
  const code = Object.fromEntries(
    pages.map((name) => [
      name,
      ["js", "wxml"]
        .map((ext) => readFileSync(`miniprogram/pages/${name}/${name}.${ext}`, "utf8"))
        .join("\n"),
    ]),
  );
  expect(Object.values(code).join("\n")).not.toMatch(
    /周晚晴|杭州植萃生物|西溪文创|陈老师|护肤品测评|口播节奏示范|91330106|68%|wx\.showModal|订单分润|佣金抽成|课程定价/,
  );
  expect(code.teacher).toContain("课程作业（无收入）");
  expect(code.teacher).toContain("商单任务（有收入）");
  expect(code["teacher-publish"]).toMatch(
    /teacher\/videos[\s\S]*action: 'attach'[\s\S]*action: 'submit'/,
  );
  expect(code.enterprise).toContain("/pages/merchant/recruit");
  expect(code.enterprise).toContain("merchant/jobs");
  expect(code.agent).toContain("agent/verifications");
  expect(code.agent).toContain("agent/workbench");
  expect(code["admin-lite"]).toContain("admin/reviews");
  expect(code["admin-lite"]).toContain("admin/creator-contracts");
});

test("老师小程序读取本地视频分段，失败不报成功，重试使用服务端确认位置", async () => {
  const chunk = 1024 ** 2;
  const offsets: number[] = [];
  const readings: number[] = [];
  let received = 0,
    failOnce = true;
  let instance: any;
  const store = new Map();
  vi.stubGlobal("Page", (page: any) => {
    instance = {
      ...page,
      data: { ...page.data },
      setData(v: object) {
        Object.assign(this.data, v);
      },
    };
  });
  vi.stubGlobal("wx", {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
    chooseMedia: (o: any) =>
      o.success({ tempFiles: [{ size: chunk + 10, tempFilePath: "fixture.mp4" }] }),
    getFileSystemManager: () => ({
      readFile: (o: any) => {
        readings.push(o.position);
        o.success({ data: new ArrayBuffer(o.length) });
      },
    }),
    request: (o: any) => {
      const respond = (data: object) => o.success({ statusCode: 200, data: { code: 0, data } });
      if (o.url.endsWith("teacher/courses"))
        return respond({
          course: null,
          categories: [],
          videos: received === chunk + 10 ? [{ id: "v" }] : [],
        });
      if (o.method === "GET") return respond({ id: "v", offset: received });
      if (o.method === "POST") {
        expect(o.data.title).toBe("标题 / 你好 + % 📹");
        return respond({ id: "v", offset: 0 });
      }
      const offset = Number(o.header["x-video-offset"]);
      if (o.header["x-video-complete"]) return respond({ id: "v", offset, complete: true });
      offsets.push(offset);
      received += o.data.byteLength;
      if (failOnce) {
        failOnce = false;
        return o.fail();
      }
      respond({ id: "v", offset: received });
    },
  });
  http.saveSession({ token: "test", user: { id: "teacher" } });
  require("../miniprogram/pages/teacher-publish/teacher-publish.js");
  await instance.onLoad();
  instance.chooseVideo();
  instance.setData({ videoTitle: "标题 / 你好 + % 📹" });
  await instance.uploadVideo();
  expect(instance.data.error).toMatch(/重试/);
  expect(instance.data.message).toBe("");
  await instance.uploadVideo();
  expect(offsets).toEqual([0, chunk]);
  expect(readings).toEqual([0, chunk]);
  expect(instance.data).toMatchObject({ received: 100, message: "视频已保存，尚未关联课程" });
});
