import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { fail, ok } from "@/lib/api-response";
import { hasMoneyClaim } from "@/lib/content-guard";
import { db } from "@/lib/db";
import { privateJson, forbidden, verifiedMember } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";
const title = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((text) => !hasMoneyClaim(text));
const id = z.string().min(1).max(100);
const edit = z
  .object({
    action: z.literal("save"),
    id: id.optional(),
    title,
    summary: z
      .string()
      .trim()
      .max(2500)
      .refine((text) => !hasMoneyClaim(text)),
    categoryId: id,
  })
  .strict();
const input = z.discriminatedUnion("action", [
  edit,
  z.object({ action: z.literal("attach"), id, title, videoId: z.uuid() }).strict(),
  z.object({ action: z.literal("submit"), id }).strict(),
]);

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !(await verifiedMember(user, "creator"))) return forbidden();
  const courseId = new URL(req.url).searchParams.get("id");
  const where = { ownerId: user.id, isSample: false };
  const select = {
    id: true,
    title: true,
    summary: true,
    categoryId: true,
    status: true,
    reviewStatus: true,
    reviewNote: true,
    lessons: {
      orderBy: { order: "asc" as const },
      select: { id: true, order: true, title: true, videoUrl: true },
    },
  };
  const course = courseId
    ? await db.course.findFirst({ where: { ...where, id: courseId }, select })
    : null;
  if (courseId && !course) return forbidden();
  const [items, categories, records] = await Promise.all([
    courseId ? [] : db.course.findMany({ where, select, orderBy: { updatedAt: "desc" }, take: 50 }),
    db.category.findMany({
      where: { scope: "course" },
      orderBy: { sort: "asc" },
      select: { id: true, name: true },
    }),
    db.auditLog.findMany({
      where: { action: "video.upload", userId: user.id, targetType: "video" },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { targetId: true, detail: true },
    }),
  ]);
  const attached = new Set(
    (
      await db.lesson.findMany({
        where: {
          course: where,
          videoUrl: { in: records.map(({ targetId }) => videoUrl(targetId)) },
        },
        select: { videoUrl: true },
      })
    ).map((lesson) => lesson.videoUrl),
  );
  const videos = records.flatMap(({ targetId, detail }) => {
    if (!detail || attached.has(videoUrl(targetId))) return [];
    const { title } = JSON.parse(detail);
    return [{ id: targetId, title }];
  });
  return privateJson(ok({ items, course, categories, videos }));
}

const videoUrl = (id: string) => `/api/v1/admin/videos/${id}`;

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !(await verifiedMember(user, "creator"))) return forbidden();
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return privateJson(fail("请检查课程资料，勿填写商业金额"), 400);
  const form = parsed.data;
  if (form.action === "save") {
    const category = await db.category.findFirst({
      where: { id: form.categoryId, scope: "course" },
      select: { id: true },
    });
    if (!category) return privateJson(fail("课程分类无效"), 400);
    if (!form.id) {
      const course = await db.course.create({
        data: {
          title: form.title,
          summary: form.summary,
          categoryId: form.categoryId,
          ownerId: user.id,
          source: "owned",
        },
      });
      return privateJson(ok({ id: course.id }), 201);
    }
  }
  const courseId = form.id!;
  return db.$transaction(async (tx) => {
    const own = { id: courseId, ownerId: user.id, isSample: false };
    if (!(await tx.course.findFirst({ where: own, select: { id: true } }))) return forbidden();
    // Serialize editing, attaching and submitting on the same course row.
    const locked = await tx.course.updateMany({
      where: {
        ...own,
        status: "draft",
        OR: [{ reviewStatus: null }, { reviewStatus: { in: ["rejected", "needs_info"] } }],
      },
      data: { updatedAt: new Date() },
    });
    if (!locked.count) return privateJson(fail("仅草稿或退回课程可修改"), 409);
    if (form.action === "save") {
      const { title, summary, categoryId } = form;
      await tx.course.update({ where: { id: courseId }, data: { title, summary, categoryId } });
    } else if (form.action === "attach") {
      const recording = await tx.auditLog.findFirst({
        where: {
          userId: user.id,
          targetId: form.videoId,
          action: "video.upload",
          targetType: "video",
        },
        select: { id: true },
      });
      if (!recording) return forbidden();
      const url = videoUrl(form.videoId);
      const last = await tx.lesson.findFirst({
        where: { courseId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      if (await tx.lesson.findFirst({ where: { courseId, videoUrl: url }, select: { id: true } }))
        return privateJson(ok({ id: courseId }));
      await tx.lesson.create({
        data: { courseId, title: form.title, order: (last?.order ?? 0) + 1, videoUrl: url },
      });
    } else {
      if (
        !(await tx.lesson.findFirst({
          where: { courseId, videoUrl: { startsWith: "/api/v1/admin/videos/" } },
          select: { id: true },
        }))
      ) {
        return privateJson(fail("请先关联至少一个视频课时"), 400);
      }
      await tx.course.update({
        where: { id: courseId },
        data: { reviewStatus: "pending", reviewNote: null },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "course.submit",
          targetType: "course",
          targetId: courseId,
        },
      });
    }
    return privateJson(ok({ id: courseId }));
  });
}
