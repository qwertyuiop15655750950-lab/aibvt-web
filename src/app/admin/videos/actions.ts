"use server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertPublicText } from "@/lib/content-guard";
import { revalidatePath } from "next/cache";
export async function attachVideo(form: FormData) {
  const actor = await requireRole("admin");
  const videoId = String(form.get("videoId") || "");
  const courseId = String(form.get("courseId") || "");
  const title = String(form.get("title") || "").trim();
  if (!/^[0-9a-f-]{36}$/.test(videoId) || !courseId || !title || title.length > 120)
    throw Error("请选择课程并填写有效课时标题");
  assertPublicText("课时标题", title);
  await db.$transaction(async (tx) => {
    // Serialize additions to one course so concurrent clicks cannot reuse lesson order.
    await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${courseId} FOR UPDATE`;
    const course = await tx.course.findUnique({ where: { id: courseId } });
    const video = await tx.auditLog.findFirst({
      where: { action: "video.upload", targetType: "video", targetId: videoId },
    });
    if (!course || !video) throw Error("课程或视频不存在");
    const url = `/api/v1/admin/videos/${videoId}`;
    if (await tx.lesson.findFirst({ where: { courseId, videoUrl: url } })) return;
    const last = await tx.lesson.findFirst({ where: { courseId }, orderBy: { order: "desc" } });
    const lesson = await tx.lesson.create({
      data: { courseId, title, order: (last?.order || 0) + 1, videoUrl: url },
    });
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "video.attach",
        targetType: "course",
        targetId: courseId,
        detail: JSON.stringify({ videoId, lessonId: lesson.id }),
      },
    });
  });
  revalidatePath("/admin/videos");
  revalidatePath("/admin/video-library");
  revalidatePath("/admin/courses");
}

export async function attachVideoWithFeedback(
  _previous: { ok: boolean; message: string },
  form: FormData,
) {
  await requireRole("admin");
  try {
    await attachVideo(form);
    return { ok: true, message: "已添加到课程，课程发布状态未改变。" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const safe =
      message === "请选择课程并填写有效课时标题" ||
      message === "课程或视频不存在" ||
      message.startsWith("课时标题不得出现");
    return { ok: false, message: safe ? message : "保存失败，请稍后重试。视频素材不会丢失。" };
  }
}
