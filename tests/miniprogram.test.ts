import { pngBytes } from "./fixtures/png";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { db } from "../src/lib/db";
import { POST as send } from "../src/app/api/v1/auth/sms/send/route";
import { POST as login } from "../src/app/api/v1/auth/login/sms/route";
import { POST as wechat } from "../src/app/api/v1/auth/wechat/mini-login/route";
import { POST as file } from "../src/app/api/v1/verification/files/route";
import { POST as verification } from "../src/app/api/v1/verification/route";
import { POST as apply } from "../src/app/api/v1/applications/route";
import { GET as me } from "../src/app/api/v1/me/route";
import { GET as notes } from "../src/app/api/v1/hot-notes/route";
import { GET as influencers } from "../src/app/api/v1/influencers/route";
import { GET as recruits } from "../src/app/api/v1/recruits/route";
import { GET as jobs } from "../src/app/api/v1/jobs/route";

// 微信小程序全局对象在测试里由 vi.stubGlobal("wx", …) 注入，补个类型声明避免 tsc 报错。
declare const wx: any;

const load = createRequire(import.meta.url);
const net = load("../miniprogram/utils/request.js");
const { baseURL } = load("../miniprogram/utils/config.js");
const auth = load("../miniprogram/utils/auth.js");
const lists = load("../miniprogram/utils/lists.js");
function storage() {
  const map = new Map();
  return {
    getStorageSync: (k: string) => map.get(k),
    setStorageSync: (k: string, v: unknown) => map.set(k, v),
    removeStorageSync: (k: string) => map.delete(k),
  };
}
function page(name: string) {
  let instance: any;
  vi.stubGlobal("Page", (p: any) => {
    instance = {
      ...p,
      data: { ...p.data },
      setData(v: object) {
        Object.assign(this.data, v);
      },
    };
  });
  const p = load.resolve("../miniprogram/pages/" + name + "/" + name + ".js");
  delete load.cache[p];
  load(p);
  return instance;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("管理端快速切换或关闭课时预览时忽略先前的弱网回包", async () => {
  const calls: any[] = [];
  vi.stubGlobal("wx", { ...storage(), request: (o: any) => calls.push(o) });
  net.saveSession({ token: "test", user: { id: "admin" } });
  const p = page("admin-lite");
  const open = (lesson: string) =>
    p.preview({ currentTarget: { dataset: { id: "course", lesson } } });
  const success = (i: number) =>
    calls[i].success({
      statusCode: 200,
      data: { code: 0, data: { playbackUrl: "/fixture-" + i } },
    });
  const first = open("one"),
    second = open("two");
  success(1);
  await second;
  success(0);
  await first;
  expect(p.data.playbackUrl).toBe(baseURL + "/fixture-1");
  const closed = open("three");
  p.closePreview();
  success(2);
  await closed;
  expect(p.data.playbackUrl).toBe("");
});
test("课程详情忽略过期响应和退出后的回调", async () => {
  const calls: any[] = [];
  const title = vi.fn();
  vi.stubGlobal("wx", {
    ...storage(),
    request: (o: any) => calls.push(o),
    setNavigationBarTitle: title,
  });
  const p = page("course-detail");
  p._alive = true;
  const first = p.load("first"),
    second = p.load("second");
  calls[1].success({
    statusCode: 200,
    data: { code: 0, data: { id: "second", title: "新课程", lessons: [] } },
  });
  await second;
  calls[0].success({
    statusCode: 200,
    data: { code: 0, data: { id: "first", title: "旧课程", lessons: [] } },
  });
  await first;
  expect(p.data.course.id).toBe("second");
  expect(title).toHaveBeenCalledTimes(1);
  const last = p.load("last");
  p.onUnload();
  calls[2].fail();
  await last;
  expect(p.data.error).toBe("");
  expect(p.data.course.id).toBe("second");
});
test("课时从服务端优先回读，不暴露上一账号笔记或替另一账号保存", async () => {
  const request = vi.fn((o: any) => {
    const data = o.url.endsWith("/learning")
      ? {
          items: [
            {
              lessonId: "lesson1",
              note: o.header.Authorization === "Bearer a" ? "私人云端笔记" : null,
              completed: false,
            },
          ],
        }
      : { id: "c1", title: "课程", lessons: [{ id: "lesson1", title: "课时" }] };
    o.success({ statusCode: 200, data: { code: 0, data } });
  });
  const wx = { ...storage(), request, showToast: vi.fn(), setNavigationBarTitle: vi.fn() };
  vi.stubGlobal("wx", wx);
  wx.setStorageSync("lesson_note:u1:lesson1", "旧本地内容");
  net.saveSession({ token: "a", user: { id: "u1" } });
  const first = page("lesson");
  first.onLoad({ courseId: "c1", id: "lesson1" });
  await first.onShow();
  expect(first.data.note).toBe("私人云端笔记");
  net.saveSession({ token: "b", user: { id: "u2" } });
  await first.save();
  expect(first.data.saveError).toMatch(/重新加载/);
  await first.onShow();
  expect(first.data.note).toBe("");
  const empty = page("lesson");
  empty.onLoad({});
  await empty.onShow();
  await empty.save();
  expect(empty.data.error).toMatch(/未找到课时/);
  expect(wx.showToast).not.toHaveBeenCalled();
  expect(request.mock.calls.some(([o]) => o.method === "PATCH")).toBe(false);
});
test("课时笔记发生跨会话冲突时保留草稿，核对云端后才用新版号保存", async () => {
  const requests: any[] = [];
  const respond = (o: any, data: unknown) =>
    o.success({ statusCode: 200, data: { code: 0, data } });
  let note = "初始版本",
    noteHash = "v1";
  vi.stubGlobal("wx", {
    ...storage(),
    setNavigationBarTitle: vi.fn(),
    showToast: vi.fn(),
    request(o: any) {
      if (o.method === "PATCH") {
        requests.push(o.data);
        if (noteHash === "v1") {
          note = "另一设备的笔记";
          noteHash = "v2";
          return o.success({ statusCode: 409, data: { code: 40000, message: "笔记已更新" } });
        }
        return respond(o, { note: o.data.note, noteHash: "v3", completed: false });
      }
      return respond(
        o,
        o.url.endsWith("/learning")
          ? { items: [{ lessonId: "l1", note, noteHash, completed: false }] }
          : { id: "c1", lessons: [{ id: "l1", title: "课时" }] },
      );
    },
  });
  net.saveSession({ token: "test", user: { id: "student" } });
  const p = page("lesson");
  p.onLoad({ courseId: "c1", id: "l1" });
  await p.onShow();
  p.note({ detail: { value: "这台设备的草稿" } });
  await p.save();
  await p.save();
  expect(requests).toEqual([{ lessonId: "l1", note: "这台设备的草稿", noteHash: "v1" }]);
  expect(p.data).toMatchObject({ note: "这台设备的草稿", noteConflict: true });
  await p.compareNote();
  expect(p.data).toMatchObject({
    note: "这台设备的草稿",
    cloudNote: "另一设备的笔记",
    noteConflict: false,
  });
  await p.save();
  expect(requests[1]).toMatchObject({ note: "这台设备的草稿", noteHash: "v2" });
});
test("拒绝无凭据写入；不把 HTTP 成功当作业务成功；401 清会话", async () => {
  const wx = { ...storage(), request: vi.fn() };
  vi.stubGlobal("wx", wx);
  await expect(net.request("me", "GET", {}, true)).rejects.toThrow("登录");
  expect(wx.request).not.toHaveBeenCalled();
  net.saveSession({ token: "fake", user: { id: "test" } });
  wx.request.mockImplementation((o) =>
    o.success({ statusCode: 200, data: { code: 40000, message: "格式错误" } }),
  );
  await expect(net.request("jobs")).rejects.toThrow("格式错误");
  expect(wx.request.mock.calls[0][0].header.Authorization).toBeUndefined();
  wx.request.mockImplementation((o) => o.success({ statusCode: 401, data: { code: 40100 } }));
  await expect(net.request("me", "GET", {}, true)).rejects.toThrow("过期");
  expect(net.session().token).toBeUndefined();
});
test("正式 HTTPS 请求失败时提示网络错误", async () => {
  vi.stubGlobal("wx", { ...storage(), request: (o: any) => o.fail({ errMsg: "request:fail" }) });
  await expect(net.request("home")).rejects.toThrow("网络不可用");
});
test("榜单按传入页码取数，旧响应不覆盖新响应；公开卡片不透出报价", async () => {
  const calls: any[] = [];
  vi.stubGlobal("wx", { ...storage(), request: (opts: unknown) => calls.push(opts) });
  const base = lists.listing("hot-notes");
  const p: any = {
    ...base,
    data: { ...base.data },
    setData(v: object) {
      Object.assign(this.data, v);
    },
  };
  const first = p.load(1),
    second = p.load(2);
  expect(calls[1].data.page).toBe(2);
  calls[1].success({
    statusCode: 200,
    data: {
      code: 0,
      data: { items: [{ id: "b", title: "佣金100元" }], page: 2, pageSize: 10, total: 11 },
    },
  });
  await second;
  calls[0].success({
    statusCode: 200,
    data: { code: 0, data: { items: [], page: 1, pageSize: 10, total: 11 } },
  });
  await first;
  expect(p.data.page).toBe(2);
  expect(p.data.items[0].title).toBe("内容详情");
});
test("未授权手机号不发起微信登录；平台失败后可选择短信", async () => {
  vi.stubGlobal("wx", { ...storage(), login: vi.fn() });
  await expect(auth.wechat("")).rejects.toThrow("未授权手机号");
});
test("首页标题按微信胶囊位置自适应并保持居中安全区", () => {
  vi.stubGlobal("wx", {
    ...storage(),
    getWindowInfo: () => ({ statusBarHeight: 47, windowWidth: 390 }),
    getMenuButtonBoundingClientRect: () => ({ top: 51, left: 291, height: 32 }),
  });
  const p = page("index");
  p.setNativeHeader();
  expect(p.data).toMatchObject({ navTop: 47, navHeight: 40, navReserve: 107 });
  const mine = page("mine");
  mine.setNativeHeader();
  expect(mine.data).toMatchObject({ navTop: 47, navHeight: 40, navReserve: 107 });
});
test("登录后可保存微信头像和昵称", async () => {
  const request = vi.fn((o: any) =>
    o.success({
      statusCode: 200,
      data: {
        code: 0,
        data: o.url.endsWith("/me")
          ? {
              id: "u1",
              nickname: "新昵称",
              avatarUrl: "/uploads/avatar.webp",
              verification: null,
              applications: [],
            }
          : { url: "/uploads/avatar.webp" },
      },
    }),
  );
  const uploadFile = vi.fn((o: any) =>
    o.success({
      statusCode: 200,
      data: JSON.stringify({ code: 0, data: { url: "/uploads/avatar.webp" } }),
    }),
  );
  vi.stubGlobal("wx", { ...storage(), request, uploadFile, showToast: vi.fn() });
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("mine");
  await p.chooseAvatar({ detail: { avatarUrl: "temp-avatar" } });
  expect(uploadFile).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringContaining("/api/v1/user/avatar"),
      filePath: "temp-avatar",
      name: "file",
    }),
  );
  p.data.me = { nickname: "旧昵称" };
  await p.saveNickname({ detail: { value: "新昵称" } });
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringContaining("/api/v1/user/profile"),
      method: "PATCH",
      data: { nickname: "新昵称" },
    }),
  );
});
test("发布招聘需求：已认证商家进发布页，普通用户引导去商家认证", async () => {
  const navigateTo = vi.fn(),
    showModal = vi.fn();
  const wxStub: any = {
    ...storage(),
    navigateTo,
    showModal,
    showToast: vi.fn(),
    request: (o: any) =>
      o.success({
        statusCode: 200,
        data: {
          code: 0,
          data: { id: "u1", memberType: "merchant", verification: { status: "approved" } },
        },
      }),
  };
  vi.stubGlobal("wx", wxStub);
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("recruits");
  await p.publish();
  expect(navigateTo).toHaveBeenCalledWith({ url: "/pages/merchant/recruit" });

  wxStub.request = (o: any) =>
    o.success({
      statusCode: 200,
      data: { code: 0, data: { id: "u2", memberType: "member", verification: null } },
    });
  await p.publish();
  expect(showModal).toHaveBeenCalled();
  expect(navigateTo).toHaveBeenCalledTimes(1);
});
test("达人卡进入新版详情页，只传 ID 而不缓存公开结果", async () => {
  const navigateTo = vi.fn(),
    setStorageSync = vi.fn();
  vi.stubGlobal("wx", { ...storage(), setStorageSync, navigateTo });
  const p = page("influencers");
  p.data.items = [{ id: "a", url: "https://www.xiaohongshu.com/user/profile/x" }];
  p.openProfile({ currentTarget: { dataset: { i: 0 } } });
  expect(setStorageSync).not.toHaveBeenCalled();
  expect(navigateTo).toHaveBeenCalledWith({
    url: "/pages/influencer-detail/influencer-detail?id=a",
  });
});
test("招募详情提交到统一报名接口并符合后端字段", async () => {
  const request = vi.fn((o: any) =>
    o.success({ statusCode: 200, data: { code: 0, data: { id: "a1", status: "pending" } } }),
  );
  vi.stubGlobal("wx", { ...storage(), request, showModal: vi.fn(), showToast: vi.fn() });
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("recruit-detail");
  p._alive = true;
  p.jobId = "r1";
  p.data = {
    ...p.data,
    job: { canApply: true },
    city: "杭州",
    track: 1,
    tags: ["note"],
    applyWx: "wx-test",
    applyPhone: "13900000000",
    applyAccountName: "测试达人",
    applyWorks: "https://example.com/work",
  };
  p.openApply();
  await p.submit();
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringContaining("/api/v1/applications"),
      method: "POST",
      data: {
        recruitId: "r1",
        city: "杭州",
        track: "meizhuang",
        tags: ["note"],
        contact: "wx-test / 13900000000",
        accountName: "测试达人",
        accountUrl: "https://example.com/work",
      },
    }),
  );
});
test("招募详情按钮、分步表单与提交处理器完整绑定", () => {
  const wxml = readFileSync(
    join(process.cwd(), "miniprogram/pages/recruit-detail/recruit-detail.wxml"),
    "utf8",
  );
  for (const binding of [
    'bindtap="openApply"',
    'wx:if="{{showApply}}"',
    'bindtap="closeApply"',
    'bindinput="onCity"',
    'bindchange="selectTrack"',
    'bindchange="toggleTag"',
    'bindinput="onWx"',
    'bindinput="onPhone"',
    'bindinput="onAccountName"',
    'bindinput="onWorks"',
    'bindtap="nextStep"',
  ])
    expect(wxml).toContain(binding);
  const wxStub = { ...storage(), showModal: vi.fn(), showToast: vi.fn(), switchTab: vi.fn() };
  vi.stubGlobal("wx", wxStub);
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("recruit-detail");
  p.data.job = { canApply: true };
  p.openApply();
  expect(p.data).toMatchObject({ showApply: true, step: 1 });
});
test("招募报名断网保留表单、无自动补传、连击只发一次并可手动重试", async () => {
  const request = vi.fn(),
    wx = { ...storage(), request, showModal: vi.fn(), showToast: vi.fn() };
  vi.stubGlobal("wx", wx);
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("recruit-detail");
  p.onLoad({ id: "r1" });
  p.setData({ job: { canApply: false } });
  p.openApply();
  expect(p.data.showApply).toBe(false);
  p.setData({ job: { canApply: true } });
  p.openApply();
  p.setData({
    step: 4,
    city: "无锡",
    tags: ["note"],
    applyWx: "非法",
    applyPhone: "13900000000",
    applyAccountName: "达人",
    applyWorks: "https://example.com/work",
  });
  await p.submit();
  expect(request).not.toHaveBeenCalled();
  expect(p.data.step).toBe(2);
  p.setData({ step: 4, applyWx: "wx-fixture" });
  const sending = p.nextStep();
  await p.nextStep();
  expect(request).toHaveBeenCalledTimes(1);
  const first = request.mock.calls[0][0];
  first.fail();
  await sending;
  expect(p.data).toMatchObject({
    showApply: true,
    step: 4,
    applyPhone: "13900000000",
    submitError: "提交失败，表单内容已保留，请检查网络后点击重试",
  });
  expect(wx.getStorageSync("aibvt_apply_pending")).toBeUndefined();
  const retry = p.nextStep();
  const second = request.mock.calls[1][0];
  expect(second.data).toEqual(first.data);
  second.success({ statusCode: 200, data: { code: 0, data: { id: "a1" } } });
  await retry;
  expect(p.data).toMatchObject({ showApply: false, submitted: true, submitError: "" });
  for (const ext of ["js", "wxml"]) {
    const source = readFileSync(
      join(process.cwd(), "miniprogram/pages/recruit-detail/recruit-detail." + ext),
      "utf8",
    );
    expect(source).not.toMatch(/补传|已暂存报名|aibvt_apply_pending/);
  }
});
test("达人切换城市与清空筛选时全量恢复，晚到的旧错误不遮盖新数据", async () => {
  const calls: any[] = [];
  vi.stubGlobal("wx", { ...storage(), request: (o: any) => calls.push(o) });
  const p = page("influencers");
  p.onLoad();
  const old = p.onCity({ detail: { value: "上海" } }),
    reset = p.onCity({ detail: { value: " " } });
  expect(calls.map((o) => o.data.city)).toEqual(["上海", ""]);
  calls[1].success({
    statusCode: 200,
    data: {
      code: 0,
      data: {
        items: [{ id: "fresh", name: "达人", followerText: "收入50万" }],
        page: 1,
        pageSize: 50,
        total: 70,
      },
    },
  });
  await reset;
  calls[0].success({ statusCode: 503, data: { code: 50000, message: "旧错误" } });
  await old;
  expect(p.data).toMatchObject({
    items: [{ id: "fresh", followerText: "未公开" }],
    total: 70,
    more: true,
    error: "",
  });
  const failed = p.retry();
  calls[2].success({ statusCode: 503, data: { code: 50000, message: "达人资料加载失败，请重试" } });
  await failed;
  expect(p.data).toMatchObject({ error: "达人资料加载失败，请重试", items: [], loading: false });
  const wxml = readFileSync(
    join(process.cwd(), "miniprogram/pages/influencers/influencers.wxml"),
    "utf8",
  );
  expect(wxml.indexOf('wx:elif="{{error}}"')).toBeLessThan(
    wxml.indexOf('wx:elif="{{!items.length}}"'),
  );
});
test("微信取消授权降级至短信；头像失败重试并以服务端回读为准", async () => {
  const uploadFile = vi.fn((o: any) => o.fail());
  const request = vi.fn((o: any) =>
    o.success({
      statusCode: 200,
      data: {
        code: 0,
        data: { id: "u1", nickname: "保留的昵称", avatarUrl: "/avatars/saved.png" },
      },
    }),
  );
  const wx = { ...storage(), request, uploadFile, showToast: vi.fn() };
  vi.stubGlobal("wx", wx);
  const p = page("mine");
  await p.wechatLogin({ detail: { errMsg: "getPhoneNumber:fail user deny" } });
  expect(p.data.showSms).toBe(true);
  expect(request).not.toHaveBeenCalled();
  net.saveSession({ token: "t", user: { id: "u1" } });
  await p.onShow();
  await p.chooseAvatar({ detail: { avatarUrl: "temp-avatar" } });
  expect(p.data.avatarRetry).toBe(true);
  uploadFile.mockImplementationOnce((o: any) =>
    o.success({ statusCode: 200, data: { code: 0, data: { url: "/ignored.png" } } }),
  );
  await p.retryAvatar();
  expect(uploadFile).toHaveBeenCalledTimes(2);
  expect(p.data).toMatchObject({
    avatarRetry: false,
    me: { avatarUrl: net.assetUrl("/avatars/saved.png"), nickname: "保留的昵称" },
  });
});
test("同一个「我的」页面重新进入，逐次回读实名与报名最新五态", async () => {
  let status: string | null = null;
  const request = vi.fn((o: any) =>
    o.success({
      statusCode: 200,
      data: {
        code: 0,
        data: {
          id: "u1",
          verification: status ? { status } : null,
          applications: status ? [{ id: "a1", status }] : [],
        },
      },
    }),
  );
  vi.stubGlobal("wx", { ...storage(), request });
  net.saveSession({ token: "t", user: { id: "u1" } });
  const center = page("mine");
  for (const [raw, label] of [
    [null, "未申请"],
    ["pending", "审核中"],
    ["needs_info", "待补资料"],
    ["rejected", "驳回"],
    ["approved", "通过"],
  ]) {
    status = raw;
    await center.onShow();
    expect(center.data.me.verification).toBe(label);
    expect(center.data.me.applications).toEqual(
      raw ? [expect.objectContaining({ status: label })] : [],
    );
  }
  expect(request).toHaveBeenCalledTimes(5);
});
test("身份申请表单与微信图片选择完整绑定", () => {
  const wxml = readFileSync(
    join(process.cwd(), "miniprogram/pages/verification/verification.wxml"),
    "utf8",
  );
  for (const binding of [
    'bindsubmit="submit"',
    'bindtap="pickType"',
    'bindtap="choose"',
    'form-type="submit"',
    'name="realName"',
    'name="phone"',
    'name="idCardNo"',
    'name="school"',
    'name="businessName"',
    'name="businessLicenseNo"',
    'name="consent"',
  ])
    expect(wxml).toContain(binding);
  const showToast = vi.fn();
  vi.stubGlobal("wx", { ...storage(), showToast, chooseMedia: vi.fn(), switchTab: vi.fn() });
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("verification");
  p.onLoad();
  p.saveDraft();
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({ title: expect.stringContaining("当前页") }),
  );
});
test("身份入口只按后台返回的审核结果开放", async () => {
  const navigateTo = vi.fn(),
    switchTab = vi.fn();
  vi.stubGlobal("wx", {
    ...storage(),
    navigateTo,
    switchTab,
    showToast: vi.fn(),
    request: (o: any) =>
      o.success({
        statusCode: 200,
        data: {
          code: 0,
          data: {
            role: "member",
            memberType: "merchant",
            verification: { memberType: "merchant", status: "approved" },
          },
        },
      }),
  });
  net.saveSession({ token: "t", user: { id: "u1" } });
  const p = page("roles");
  await p.load();
  expect(p.data.roles.find((item: any) => item.key === "merchant")).toMatchObject({
    available: true,
    status: "已通过",
  });
  expect(p.data.roles.find((item: any) => item.key === "creator")).toMatchObject({
    available: false,
    status: "未申请",
  });
  p.open({ currentTarget: { dataset: { key: "merchant" } } });
  expect(navigateTo).toHaveBeenCalledWith({ url: "/pages/enterprise/enterprise" });
});
test("课程与达人页面渲染后台数据而不是写死演示卡", () => {
  const courseList = readFileSync(
    join(process.cwd(), "miniprogram/pages/courses/courses.wxml"),
    "utf8",
  );
  const courseDetail = readFileSync(
    join(process.cwd(), "miniprogram/pages/course-detail/course-detail.wxml"),
    "utf8",
  );
  const talents = readFileSync(
    join(process.cwd(), "miniprogram/pages/influencers/influencers.wxml"),
    "utf8",
  );
  expect(courseList).toContain('wx:for="{{visibleItems}}"');
  expect(courseList).toContain("{{item.title}}");
  expect(courseDetail).toContain("{{course.title}}");
  expect(courseDetail).toContain('wx:for="{{course.lessons}}"');
  expect(talents).toContain('wx:for="{{items}}"');
  expect(talents).toContain("{{item.title}}");
  expect(courseList).not.toContain("校园短视频拍摄与剪辑实战");
  expect(talents).not.toContain("林知夏");
});
test("后台相对资源地址转换为小程序可访问的服务器地址", () => {
  expect(net.assetUrl("/uploads/a.webp")).toBe("https://xhskol.com/uploads/a.webp");
  expect(net.assetUrl("https://cdn.example.com/a.webp")).toBe("https://cdn.example.com/a.webp");
  expect(net.assetUrl("")).toBe("");
});
test("小程序 WXML 事件均有对应页面处理器", () => {
  const pages = join(process.cwd(), "miniprogram/pages");
  vi.stubGlobal("wx", { ...storage() });
  for (const name of readdirSync(pages)) {
    const wxml = join(pages, name, name + ".wxml"),
      js = join(pages, name, name + ".js");
    try {
      const source = readFileSync(wxml, "utf8"),
        instance = page(name);
      const handlers = [...source.matchAll(/\b(?:bind|catch)[a-z]+="([A-Za-z_$][\w$]*)"/g)].map(
        (m) => m[1],
      );
      for (const handler of new Set(handlers))
        expect(typeof instance[handler], `${name}.${handler}`).toBe("function");
    } catch (error: any) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
});
describe.skipIf(process.env.AIBVT_DATABASE_TESTS !== "1")(
  "小程序客户端 → 实际 Next 路由 → PostgreSQL",
  () => {
    test("短信登录、微信同号合并、四类浏览、上传实名、报名和进度回读", async () => {
      const tag = "mini-" + randomUUID(),
        phone = "19" + String(randomInt(0, 1e9)).padStart(9, "0");
      expect(await db.user.findUnique({ where: { phone } })).toBeNull();
      const temp = await mkdtemp(join(tmpdir(), "aibvt-mini-"));
      vi.stubEnv("UPLOAD_DIR", temp);
      vi.stubEnv("NEXTAUTH_SECRET", "only-for-mini-contract-test");
      vi.stubEnv("WECHAT_APPID", "mock");
      vi.stubEnv("WECHAT_SECRET", "mock");
      vi.stubEnv("WECHAT_ACCESS_TOKEN", "mock");
      vi.stubGlobal("fetch", async (s: string) => {
        if (s.startsWith("https://api.weixin.qq.com/sns/jscode2session?"))
          return Response.json({ openid: tag });
        if (s.startsWith("https://api.weixin.qq.com/wxa/business/getuserphonenumber?"))
          return Response.json({ phone_info: { purePhoneNumber: phone } });
        throw Error("测试禁止外部网络");
      });
      const api: Record<string, (req: Request) => Promise<Response>> = {
        "auth/sms/send": send,
        "auth/login/sms": login,
        "auth/wechat/mini-login": wechat,
        "verification/files": file,
        verification,
        applications: apply,
        me,
        "hot-notes": notes,
        influencers,
        recruits,
        jobs,
      };
      async function dispatch(o: any, upload: boolean) {
        const url = new URL(o.url);
        expect(url.origin).toBe(new URL(baseURL).origin);
        let body: BodyInit | undefined;
        if (upload) {
          const form = new FormData();
          form.set(o.name, new File([pngBytes], "fixture.png", { type: "image/png" }));
          form.set("field", o.formData.field);
          body = form;
        } else if (o.method === "GET") {
          for (const [k, v] of Object.entries(o.data)) url.searchParams.set(k, String(v));
        } else body = JSON.stringify(o.data);
        const res = await api[url.pathname.slice(8)](
          new Request(url, { method: upload ? "POST" : o.method, headers: o.header, body }),
        );
        o.success({ statusCode: res.status, data: upload ? await res.text() : await res.json() });
      }
      const toast = vi.fn();
      vi.stubGlobal("wx", {
        ...storage(),
        request: (o: any) => dispatch(o, false).catch(o.fail),
        uploadFile: (o: any) => dispatch(o, true).catch(o.fail),
        login: (o: any) => o.success({ code: "mock-login" }),
        switchTab: vi.fn(),
        showToast: toast,
        showModal: vi.fn(),
      });
      try {
        await auth.send(phone);
        await expect(auth.send(phone)).rejects.toThrow("频繁");
        const otp = await db.smsCode.findFirstOrThrow({ where: { phone } });
        await auth.sms(phone, otp.code);
        const user = net.session().user.id;
        await auth.wechat("mock-phone");
        expect(net.session().user.id).toBe(user);
        for (const kind of ["influencers", "hot-notes", "recruits", "jobs"])
          expect(await net.request(kind, "GET", { page: 1, pageSize: 2 })).toMatchObject({
            page: 1,
            pageSize: 2,
          });
        const p = page("verification");
        p.onLoad();
        p.images = { idFront: { local: "fixture.png" }, studentCard: { local: "fixture.png" } };
        await p.submit({
          detail: {
            value: {
              consent: ["yes"],
              realName: "测试",
              phone,
              idCardNo: "12345" + Date.now(),
              school: tag,
              studentId: tag,
            },
          },
        });
        expect(p.data.error).toBe("");
        const item = await db.recruit.create({
          data: {
            title: tag,
            city: "测试",
            place: tag,
            eventAt: new Date(),
            content: tag,
            needNote: 1,
          },
        });
        const a = page("recruit-detail");
        a.onLoad({ id: item.id });
        a.data.job = { canApply: true };
        a.openApply();
        a.setData({
          city: "测试",
          tags: ["note"],
          applyWx: "wx-fixture",
          applyPhone: phone,
          applyAccountName: tag,
          applyWorks: "https://www.xiaohongshu.com/user/profile/test",
        });
        await a.submit();
        expect(wx.showModal).toHaveBeenCalledWith(
          expect.objectContaining({ title: expect.stringContaining("签署") }),
        );
        const enrollment = page("recruit-detail");
        enrollment.onLoad({ enroll: "1" });
        enrollment.setData({
          city: "测试",
          tags: ["note"],
          applyWx: "wx-fixture",
          applyPhone: phone,
          applyAccountName: tag,
          applyWorks: "https://www.xiaohongshu.com/user/profile/test",
        });
        await enrollment.submit();
        const center = page("mine");
        center._alive = true;
        await center.refresh();
        expect(center.data.me.verification).toBe("审核中");
        expect(center.data.me.applications).toHaveLength(1);
        expect(center.data.me.applications[0].status).toBe("审核中");
        expect(net.session().user.phone).toBeUndefined();
      } finally {
        const u = await db.user.findUnique({ where: { phone } });
        if (u) {
          await db.application.deleteMany({ where: { userId: u.id } });
          await db.verification.deleteMany({ where: { userId: u.id } });
          await db.user.delete({ where: { id: u.id } });
        }
        await db.recruit.deleteMany({ where: { title: tag } });
        await db.smsCode.deleteMany({ where: { phone } });
        await db.$disconnect();
        await rm(temp, { recursive: true, force: true });
      }
    }, 120_000);
  },
);
test("商家实名：缺必传材料不发送；失败保留本次上传结果以便重试", async () => {
  const uploads: string[] = [],
    bodies: any[] = [];
  let failOnce = true;
  vi.stubGlobal("wx", {
    ...storage(),
    uploadFile: (o: any) => {
      uploads.push(o.formData.field);
      if (o.formData.field === "idBack" && failOnce) {
        failOnce = false;
        o.fail();
        return;
      }
      o.success({
        statusCode: 200,
        data: JSON.stringify({ code: 0, data: { path: "verification/test/" + o.formData.field } }),
      });
    },
    request: (o: any) => {
      bodies.push(o.data);
      o.success({ statusCode: 200, data: { code: 0, data: { status: "pending" } } });
    },
    switchTab: vi.fn(),
  });
  net.saveSession({ token: "fixture", user: { id: "test" } });
  const p = page("verification");
  p.onLoad();
  p.pickType({ currentTarget: { dataset: { type: "merchant" } } });
  const event = {
    detail: {
      value: {
        consent: ["yes"],
        realName: "测试",
        phone: "13900000000",
        idCardNo: "123456789012345678",
        businessName: "测试企业",
        businessLicenseNo: "test",
      },
    },
  };
  await p.submit(event);
  expect(uploads).toEqual([]);
  expect(p.data.error).not.toBe("");
  p.images = {
    license: { local: "license" },
    idFront: { local: "front" },
    idBack: { local: "back" },
  };
  await p.submit(event);
  expect(bodies).toHaveLength(0);
  await p.submit(event);
  expect(uploads).toEqual(["license", "idFront", "idBack", "idBack"]);
  expect(bodies[0]).toMatchObject({
    memberType: "merchant",
    files: {
      idFront: "verification/test/idFront",
      license: "verification/test/license",
      idBack: "verification/test/idBack",
    },
  });
  expect(JSON.stringify(net.session())).not.toContain(event.detail.value.idCardNo);
});

test("课时页从课程播放接口取得地址，不使用旧管理员地址或持久化凭证", async () => {
  const wx = { ...storage(), request: vi.fn(), setNavigationBarTitle: vi.fn() };
  vi.stubGlobal("wx", wx);
  net.saveSession({ token: "session", user: { id: "u1" } });
  wx.request.mockImplementation((o) =>
    o.success({
      statusCode: 200,
      data: {
        code: 0,
        data: o.url.endsWith("/learning")
          ? { items: [{ lessonId: "l1", note: null, completed: false }] }
          : {
              id: "c1",
              title: "课时",
              lessons: [{ id: "l1", hasPlayback: true, videoUrl: "/api/v1/admin/videos/legacy" }],
            },
      },
    }),
  );
  const lesson = page("lesson");
  lesson.onLoad({ id: "l1", courseId: "c1" });
  await lesson.onShow();
  expect(lesson.data.playbackUrl).toBe("");
  const playbackUrl = "/api/v1/courses/c1/playback/l1?token=one.two.three";
  wx.request.mockImplementation((o) =>
    o.success({ statusCode: 200, data: { code: 0, data: { playbackUrl } } }),
  );
  await lesson.loadPlayback();
  expect(wx.request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringMatching(/\/courses\/c1\/playback\/l1$/),
      method: "POST",
      header: expect.objectContaining({ Authorization: "Bearer session" }),
    }),
  );
  expect(lesson.data.playbackUrl).toBe(net.assetUrl(playbackUrl));
  expect(wx.getStorageSync("selected_lesson")).toBeUndefined();
  lesson.playbackFailed();
  expect(lesson.data.playbackUrl).toBe("");
  wx.request.mockImplementation((o) =>
    o.success({
      statusCode: 200,
      data: { code: 0, data: { playbackUrl: "/api/v1/admin/videos/legacy" } },
    }),
  );
  await lesson.loadPlayback();
  expect(lesson.data.playbackUrl).toBe("");
  expect(lesson.data.playbackError).toMatch(/无效/);
});

test("小程序协议页读到底后才可签，签后以当前会话读取原图", async () => {
  const id = "cfixture";
  let signed = false;
  const canvas = {
    setStrokeStyle: vi.fn(),
    setLineWidth: vi.fn(),
    setLineCap: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    draw: vi.fn(),
  };
  const downloadFile = vi.fn((o) =>
    o.success({ statusCode: 200, tempFilePath: "wxfile://signature.png" }),
  );
  const request = vi.fn((o: any) => {
    if (o.method === "POST" && o.data.action === "sign") signed = true;
    const row = {
      id,
      status: signed ? "SIGNED" : "PENDING",
      templateVersion: "v1",
      contentSnapshot: "测试协议",
      signatureUrl: signed ? "/api/v1/contracts/" + id + "/signature" : null,
    };
    const data = o.method === "POST" ? { testMode: true } : o.data.id ? row : { items: [row] };
    o.success({ statusCode: 200, data: { code: 0, data } });
  });
  vi.stubGlobal("wx", {
    ...storage(),
    request,
    downloadFile,
    createCanvasContext: () => canvas,
    canvasToTempFilePath: (o: any) => o.success({ tempFilePath: "wxfile://draw.png" }),
    getFileSystemManager: () => ({ readFile: (o: any) => o.success({ data: "cG5n" }) }),
  });
  net.saveSession({ token: "proof-session", user: { id: "u1" } });
  const p = page("contracts");
  p.token = "proof-session";
  await p.load();
  p.confirm({ detail: { value: ["read"] } });
  await p.send();
  expect(request.mock.calls.filter(([o]) => o.method === "POST")).toHaveLength(0);
  p.bottom();
  p.confirm({ detail: { value: ["read"] } });
  await p.send();
  expect(p.data.message).toContain("不发送真实短信");
  p.start({ touches: [{ x: 1, y: 2 }] });
  p.move({ touches: [{ x: 15, y: 22 }] });
  p.onCode({ detail: { value: "123456" } });
  await p.sign();
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        action: "sign",
        id,
        version: "v1",
        agreed: true,
        code: "123456",
        signature: "cG5n",
      },
    }),
  );
  expect(p.data.contract.status).toBe("SIGNED");
  expect(downloadFile).toHaveBeenCalledWith(
    expect.objectContaining({ header: { Authorization: "Bearer proof-session" } }),
  );
  expect(p.data.signature).toBe("wxfile://signature.png");
});
