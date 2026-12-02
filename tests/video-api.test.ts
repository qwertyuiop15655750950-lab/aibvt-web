import { beforeEach, expect, test, vi } from "vitest";
const m = vi.hoisted(() => ({ user: vi.fn(), save: vi.fn(), remove: vi.fn(), create: vi.fn() }));
vi.mock("../src/lib/api-user", () => ({ activeApiUser: m.user }));
vi.mock("../src/lib/video-upload", () => ({
  MAX_VIDEO_BYTES: 2 * 1024 ** 3,
  saveVideo: m.save,
  removeVideo: m.remove,
}));
vi.mock("../src/lib/db", () => ({ db: { auditLog: { create: m.create } } }));
import { POST } from "../src/app/api/v1/admin/videos/route";
function request(headers = {}) {
  return new Request("https://example.com/api/v1/admin/videos", {
    method: "POST",
    body: "video",
    headers: { "x-file-size": "5", "x-video-title": encodeURIComponent("测试视频"), ...headers },
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  m.user.mockResolvedValue({ id: "admin", role: "admin" });
  m.save.mockResolvedValue({ id: "id", size: 5, storageKey: "videos/id.mp4" });
});
test("跨站、匿名和非管理员不能上传", async () => {
  expect((await POST(request({ origin: "https://evil.example" }))).status).toBe(403);
  m.user.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  m.user.mockResolvedValue({ role: "member" });
  expect((await POST(request())).status).toBe(403);
  expect(m.save).not.toHaveBeenCalled();
});
test("无效大小及标题在写文件之前拒绝", async () => {
  for (const headers of [
    { "x-file-size": "0" },
    { "x-file-size": String(2 * 1024 ** 3 + 1) },
    { "x-video-title": "%" },
    { "x-video-title": "" },
  ]) {
    expect((await POST(request(headers))).status).toBe(400);
  }
  expect(m.save).not.toHaveBeenCalled();
});
test("文件与元数据均保存成功才返回201", async () => {
  const response = await POST(request());
  expect(response.status).toBe(201);
  expect(m.create.mock.calls[0][0].data.detail).toContain("测试视频");
  expect(m.remove).not.toHaveBeenCalled();
});
test("元数据保存失败撤销文件且不暴露数据库错误", async () => {
  m.create.mockRejectedValue(new Error("private database detail"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(m.remove).toHaveBeenCalledWith("videos/id.mp4");
  expect(await response.text()).not.toContain("private database detail");
});
test("认证服务故障返回可识别错误而非未捕获异常", async () => {
  m.user.mockRejectedValue(new Error("private connection string"));
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private connection string");
  expect(m.save).not.toHaveBeenCalled();
});
test("私有桶元数据失败按OSS存储类型回滚", async () => {
  m.save.mockResolvedValue({ id: "id", size: 5, storageKey: "videos/id.mp4", storage: "oss" });
  m.create.mockRejectedValue(new Error("db"));
  expect((await POST(request())).status).toBe(500);
  expect(m.remove).toHaveBeenCalledWith("videos/id.mp4", "oss");
});
test("HTTPS反向代理的同站请求可以上传，外站不能冒用转发头", async () => {
  const make = (origin: string, protocol = "https") =>
    new Request("http://127.0.0.1:3002/api/v1/admin/videos", {
      method: "POST",
      body: "video",
      headers: {
        host: "xhskol.com",
        "x-forwarded-proto": protocol,
        origin,
        "x-file-size": "5",
        "x-video-title": "test",
      },
    });
  expect((await POST(make("https://xhskol.com"))).status).toBe(201);
  expect((await POST(make("https://xhskol.com", "https, https"))).status).toBe(201);
  m.save.mockClear();
  for (const origin of [
    "https://evil.example",
    "http://xhskol.com",
    "https://xhskol.com.evil.example",
    "null",
  ]) {
    expect((await POST(make(origin))).status).toBe(403);
  }
  expect(m.save).not.toHaveBeenCalled();
});
