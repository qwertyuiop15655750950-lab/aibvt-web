import { beforeEach, expect, test, vi } from "vitest";
const m = vi.hoisted(() => ({ user: vi.fn(), find: vi.fn(), url: vi.fn(), enabled: vi.fn() }));
vi.mock("../src/lib/api-user", () => ({ activeApiUser: m.user }));
vi.mock("../src/lib/db", () => ({ db: { auditLog: { findFirst: m.find } } }));
vi.mock("../src/lib/oss", () => ({ privateVideoUrl: m.url, ossEnabled: m.enabled }));
import { GET } from "../src/app/api/v1/admin/videos/[id]/route";
const id = "12345678-1234-1234-1234-123456789abc";
const request = () =>
  GET(new Request(`https://example.com/api/v1/admin/videos/${id}`), {
    params: Promise.resolve({ id }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  m.user.mockResolvedValue({ role: "admin" });
  m.enabled.mockReturnValue(true);
  m.find.mockResolvedValue({
    detail: JSON.stringify({ storage: "oss", storageKey: `videos/${id}.mp4` }),
  });
  m.url.mockResolvedValue("https://private.example/video?temporary-signature");
});
test("私有视频只在管理员验证后生成临时链接且禁止缓存", async () => {
  const response = await request();
  expect(response.status).toBe(307);
  expect(response.headers.get("Location")).toBe(
    "https://private.example/video?temporary-signature",
  );
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(m.url).toHaveBeenCalledWith(`videos/${id}.mp4`);
});
test("未授权用户拿不到私有播放链接", async () => {
  m.user.mockResolvedValue(null);
  expect((await request()).status).toBe(401);
  m.user.mockResolvedValue({ role: "member" });
  expect((await request()).status).toBe(403);
  expect(m.url).not.toHaveBeenCalled();
});
test("缺少OSS配置或记录路径非法时不生成链接", async () => {
  m.enabled.mockReturnValue(false);
  expect((await request()).status).toBe(503);
  m.enabled.mockReturnValue(true);
  m.find.mockResolvedValue({ detail: JSON.stringify({ storage: "oss", storageKey: "../secret" }) });
  expect((await request()).status).toBe(404);
  expect(m.url).not.toHaveBeenCalled();
});
