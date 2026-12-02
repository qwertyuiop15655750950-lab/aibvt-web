import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { jsonResponse, ok, publicJson } from "../src/lib/api-response";
import { publicContent } from "../src/lib/content-guard";

const load = createRequire(import.meta.url);
const net = load("../miniprogram/utils/request.js");
const base = "https://xhskol.com";
const card = "320000200001010001";
const token = "sensitive-fixture-token";
const storage = new Map<string, unknown>();
const mockWx = (extra: object) =>
  vi.stubGlobal("wx", {
    getStorageSync: (key: string) => storage.get(key),
    setStorageSync: (key: string, value: unknown) => storage.set(key, value),
    removeStorageSync: (key: string) => storage.delete(key),
    ...extra,
  });
afterEach(() => {
  storage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("请求清理非法、空值及越权 Header，保留分片头和合法超时", async () => {
  const request = vi.fn((o: any) => o.success({ statusCode: 200, data: { code: 0, data: true } }));
  const uploadFile = vi.fn((o: any) =>
    o.success({ statusCode: 200, data: '{"code":0,"data":{"path":"fixture"}}' }),
  );
  mockWx({ request, uploadFile });
  net.saveSession({ token, user: { id: "u1" } });
  expect(
    await net.request("teacher/videos", "PATCH", {}, true, {
      timeout: 120000,
      headers: {
        "content-type": "application/octet-stream",
        "x-video-id": "video-id",
        "x-video-offset": "0",
        Host: "other.test",
        CONNECTION: "close",
        Authorization: "Bearer forged",
        "x-review-preview": " \r\n",
        "x-video-complete": undefined,
        "Content-Length": "0",
        Referer: "invalid",
      },
    }),
  ).toBe(true);
  expect(request.mock.calls[0][0]).toMatchObject({
    url: base + "/api/v1/teacher/videos",
    timeout: 60000,
  });
  expect(request.mock.calls[0][0].header).toEqual({
    "Content-Type": "application/octet-stream",
    "x-video-id": "video-id",
    "x-video-offset": "0",
    Authorization: "Bearer " + token,
  });
  await net.request("home", "GET", {}, false, { timeout: NaN });
  expect(request.mock.calls[1][0].timeout).toBe(25000);
  await net.upload("studentCard", "wxfile://fixture");
  expect(uploadFile.mock.calls[0][0]).toMatchObject({
    timeout: 60000,
    name: "file",
    header: { Authorization: "Bearer " + token },
  });
  expect(uploadFile.mock.calls[0][0].header).not.toHaveProperty("Content-Type");
});

test("微信断连、HTML 错误、下载状态都可诊断但不记录正文、凭据或证件", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const request = vi.fn((o: any) =>
    o.fail({ errMsg: `request:fail net::ERR_CONNECTION_CLOSED https://bad.test/?token=${token}` }),
  );
  const downloadFile = vi.fn((o: any) =>
    o.success({ statusCode: 403, errMsg: "downloadFile:ok", tempFilePath: "wxfile://private" }),
  );
  mockWx({ request, downloadFile });
  net.saveSession({ token, user: { id: "u1" } });
  await expect(net.request("me", "GET", {}, true)).rejects.toMatchObject({
    network: true,
    status: null,
    message: expect.stringContaining("ERR_CONNECTION_CLOSED"),
    diagnostics: { url: base + "/api/v1/me", statusCode: null, response: { type: "none" } },
  });
  request.mockImplementationOnce((o: any) =>
    o.success({ statusCode: 502, errMsg: "request:ok", data: `<html>${card}</html>` }),
  );
  await expect(net.request("home")).rejects.toMatchObject({
    status: 502,
    diagnostics: { response: { type: "html/xml" } },
  });
  await expect(net.download("/api/v1/admin/reviews", { id: card })).rejects.toMatchObject({
    status: 403,
    diagnostics: { url: base + "/api/v1/admin/reviews?id=[已脱敏]", response: { type: "file" } },
  });
  expect(downloadFile.mock.calls[0][0].url).toBe(base + "/api/v1/admin/reviews?id=" + card);
  await expect(net.download("https://evil.test/signature")).rejects.toThrow("HTTPS");
  expect(downloadFile).toHaveBeenCalledTimes(1);
  const logged = JSON.stringify(warning.mock.calls);
  for (const sensitive of [card, token, "wxfile://private", "<html>"])
    expect(logged).not.toContain(sensitive);
  for (const unsafe of [
    "http://example.com/a",
    "//example.com/a",
    "https://user@example.com/a",
    "https://127.0.0.1/a",
    "http:fixture",
  ]) {
    expect(net.assetUrl(unsafe)).toBe("");
  }
});

test("证件只返回掩码，公开 JSON 和 Web 投影拦截不合规文案且保留结构化薪资/招募费用", async () => {
  const privateData = await jsonResponse(
    ok({ idCardNo: card, idCardHash: "private", draft: { note: "证件 " + card }, token: card }),
  ).json();
  expect(privateData.data).toEqual({
    idCardNo: "3200**********0001",
    draft: { note: "证件 3200**********0001" },
    token: card,
  });
  const row = {
    title: "某平台是培训机构",
    lessons: [{ content: "抽成 95%" }],
    body: "证件 " + card,
    summary: "内部成本 300",
    feePerPerson: 80,
    hourlyPay: 30,
    monthlyPay: 2000,
    publishedAt: new Date(0),
  };
  const shown = publicContent(row);
  expect(shown).toMatchObject({
    title: "内容待核实",
    body: "证件 3200**********0001",
    summary: "内容待核实",
    lessons: [{ content: "内容待核实" }],
    feePerPerson: 80,
    hourlyPay: 30,
    monthlyPay: 2000,
  });
  expect(shown.publishedAt).toBe(row.publishedAt);
  expect(await publicJson(ok(row)).json()).toEqual({
    code: 0,
    message: "ok",
    data: { ...shown, publishedAt: row.publishedAt.toISOString() },
  });
});

test("原生请求诊断不记录错误附带的 JSON 请求参数", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const credentials = {
    loginCode: "login-fixture-secret",
    phoneCode: "phone-fixture-secret",
    code: "828181",
  };
  mockWx({
    request: (o: any) => o.fail({ errMsg: "request:fail timeout " + JSON.stringify(o.data) }),
  });
  const error = await net
    .request("auth/wechat/mini-login", "POST", credentials)
    .catch((e: Error) => e);
  expect(error.message).toContain("超时");
  for (const value of Object.values(credentials)) {
    expect(JSON.stringify([warning.mock.calls, error.message, error.diagnostics])).not.toContain(
      value,
    );
  }
});

test("四端运行时无假示例/假成功提示，招聘报名不宣传自动补传，正式配置开启校验", () => {
  const pages = [
    "teacher",
    "teacher-publish",
    "enterprise",
    "agent",
    "admin-lite",
    "merchant",
    "recruit-detail",
  ];
  for (const page of pages) {
    const dir = join("miniprogram", "pages", page);
    for (const name of readdirSync(dir).filter((name) => /\.(js|wxml)$/.test(name))) {
      expect(readFileSync(join(dir, name), "utf8")).not.toMatch(
        /硬编码|演示数据|假成功|自动补传|联网.{0,12}补传|培训机构/,
      );
    }
  }
  for (const name of ["project.config", "project.private.config"]) {
    expect(
      JSON.parse(readFileSync(join("miniprogram", name + ".json"), "utf8")).setting.urlCheck,
    ).toBe(true);
  }
});
