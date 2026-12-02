import { beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), count: vi.fn() }));
vi.mock("../src/lib/api-user", () => ({ activeApiUser: mocks.user }));
vi.mock("../src/lib/db", () => ({
  db: Object.fromEntries(
    ["application", "verification", "course", "job", "recruit"].map((k) => [
      k,
      { count: mocks.count },
    ]),
  ),
}));
import { GET } from "../src/app/api/v1/admin/dashboard/route";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.count.mockResolvedValue(2);
});
test("后台统计拒绝匿名与普通用户", async () => {
  mocks.user.mockResolvedValue(null);
  expect((await GET(new Request("http://localhost"))).status).toBe(401);
  mocks.user.mockResolvedValue({ role: "member" });
  expect((await GET(new Request("http://localhost"))).status).toBe(403);
  expect(mocks.count).not.toHaveBeenCalled();
});
test("统计使用真实查询并排除示例内容", async () => {
  mocks.user.mockResolvedValue({ role: "admin" });
  const response = await GET(new Request("http://localhost"));
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toMatchObject({ code: 0, data: { courses: 2 } });
  expect(mocks.count.mock.calls.slice(2).every(([q]) => q.where.isSample === false)).toBe(true);
});
test("数据库失败不是空数据成功", async () => {
  mocks.user.mockResolvedValue({ role: "admin" });
  mocks.count.mockRejectedValue(new Error("db"));
  expect((await GET(new Request("http://localhost"))).status).toBe(503);
});
