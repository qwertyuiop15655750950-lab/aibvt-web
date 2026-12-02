import { beforeEach, expect, test, vi } from "vitest";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  lock: vi.fn(),
  course: vi.fn(),
  video: vi.fn(),
  find: vi.fn(),
  create: vi.fn(),
  audit: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({ requireRole: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.refresh }));
vi.mock("../src/lib/db", () => ({
  db: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: m.lock,
        course: { findUnique: m.course },
        auditLog: { findFirst: m.video, create: m.audit },
        lesson: { findFirst: m.find, create: m.create },
      }),
  },
}));
import { attachVideo, attachVideoWithFeedback } from "../src/app/admin/videos/actions";
function form(title = "拍摄基础") {
  const data = new FormData();
  data.set("videoId", "12345678-1234-1234-1234-123456789abc");
  data.set("courseId", "course");
  data.set("title", title);
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ id: "admin" });
  m.course.mockResolvedValue({ id: "course" });
  m.video.mockResolvedValue({ id: "upload" });
  m.create.mockResolvedValue({ id: "lesson" });
});
test("新增课时锁定课程并使用下一顺序和审计", async () => {
  m.find.mockResolvedValueOnce(null).mockResolvedValueOnce({ order: 3 });
  await attachVideo(form());
  expect(m.auth).toHaveBeenCalledWith("admin");
  expect(m.lock).toHaveBeenCalledOnce();
  expect(m.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ order: 4, courseId: "course" }),
  });
  expect(m.audit).toHaveBeenCalledOnce();
  expect(m.refresh).toHaveBeenCalledWith("/admin/courses");
});
test("重复关联不创建重复课时", async () => {
  m.find.mockResolvedValue({ id: "existing" });
  await attachVideo(form());
  expect(m.create).not.toHaveBeenCalled();
  expect(m.audit).not.toHaveBeenCalled();
});
test("无效内容或不存在的视频不能创建课时", async () => {
  await expect(attachVideo(form(""))).rejects.toThrow();
  await expect(attachVideo(form("月入一万元"))).rejects.toThrow();
  m.video.mockResolvedValue(null);
  await expect(attachVideo(form())).rejects.toThrow("课程或视频不存在");
  expect(m.create).not.toHaveBeenCalled();
});
test("关联结果明确反馈且刷新素材库，不泄漏数据库错误", async () => {
  const result = await attachVideoWithFeedback({ ok: false, message: "" }, form());
  expect(result.ok).toBe(true);
  expect(result.message).toContain("已添加到课程");
  expect(m.refresh).toHaveBeenCalledWith("/admin/video-library");
  m.course.mockRejectedValue(new Error("private connection details"));
  const failed = await attachVideoWithFeedback({ ok: false, message: "" }, form());
  expect(failed.ok).toBe(false);
  expect(failed.message).not.toContain("private connection details");
});
