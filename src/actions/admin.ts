"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { archiveContent, publishContent } from "@/lib/publish";
import { reviewApplication, type SlotCategory } from "@/lib/review";
import { assertCanActivate, deleteCarouselSlideFile, saveCarouselFile } from "@/lib/carousel";
import { parseCreatorTags } from "@/lib/influencer-tags";
import { assertPublicText } from "@/lib/content-guard";
import { savePublicImage } from "@/lib/uploads";
import { reviewWorkbenchContent } from "@/lib/workbench-review";

type Publishable = "announcement" | "course" | "creator" | "job" | "recruit" | "influencer";

// 每类内容对应的前台路径（P1-11：发布/审核后补齐 revalidatePath）
const TYPE_PATHS: Record<Publishable, { list: string; detail: (id: string) => string | null }> = {
  announcement: { list: "/announcements", detail: (id) => `/announcements/${id}` },
  course: { list: "/courses", detail: (id) => `/courses/${id}` },
  creator: { list: "/creators", detail: () => null },
  influencer: { list: "/influencers", detail: () => null },
  job: { list: "/jobs", detail: () => null },
  recruit: { list: "/recruits", detail: (id) => `/recruits/${id}` },
};

function revalidateType(type: Publishable, id?: string) {
  revalidatePath("/");
  revalidatePath(TYPE_PATHS[type].list);
  if (id) {
    const d = TYPE_PATHS[type].detail(id);
    if (d) revalidatePath(d);
  }
}

// 示例去标的正式替换流程（P0-3）：
// 创建正式内容时可传 replaceSampleId——同一事务内删掉指定的示例行、创建正式行，
// 并记一条 `${type}.sample-replaced` 审计。示例标记只能经此流程去掉，
// 更新（update*）接口一律不接受 isSample 字段，发布（publishContent）仍拦截 isSample。
async function consumeReplaceSample(
  tx: {
    [k: string]:
      | {
          findUnique: (a: { where: { id: string } }) => Promise<{ isSample?: boolean } | null>;
          delete: (a: { where: { id: string } }) => Promise<unknown>;
        }
      | { create: (a: { data: Record<string, unknown> }) => Promise<unknown> };
  },
  type: Publishable,
  sampleId: string,
  actorId: string,
) {
  const model = tx[type] as {
    findUnique: (a: { where: { id: string } }) => Promise<{ isSample?: boolean } | null>;
    delete: (a: { where: { id: string } }) => Promise<unknown>;
  };
  const row = await model.findUnique({ where: { id: sampleId } });
  if (!row) throw new Error("要替换的示例条目不存在");
  if (!row.isSample) throw new Error("只能替换示例条目，正式内容不可经此流程删除");
  await model.delete({ where: { id: sampleId } });
  await (
    tx.auditLog as { create: (a: { data: Record<string, unknown> }) => Promise<unknown> }
  ).create({
    data: {
      userId: actorId,
      action: `${type}.sample-replaced`,
      targetType: type,
      targetId: sampleId,
    },
  });
}

function replaceSampleIdOf(fd: FormData): string | null {
  const v = String(fd.get("replaceSampleId") ?? "").trim();
  return v || null;
}

function isSampleOf(fd: FormData): boolean {
  // P0-3：checkbox 不勾时 get() 返回 null，旧写法恒判为 true 是 bug；只认 "on"。
  return fd.get("isSample") === "on";
}

// 更新接口只改表单里实际提交的字段：编辑表单没放的字段（如公告正文）保持原值，不被清空。
function optStr(fd: FormData, key: string): string | undefined {
  return fd.has(key) ? String(fd.get(key) ?? "") : undefined;
}
function optNullStr(fd: FormData, key: string): string | null | undefined {
  if (!fd.has(key)) return undefined;
  const v = String(fd.get(key) ?? "").trim();
  return v || null;
}

function payOrNull(v: FormDataEntryValue | null): number | null {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function reqStr(fd: FormData, key: string, label: string): string {
  const v = String(fd.get(key) ?? "").trim();
  if (!v) throw new Error(`${label}必填`);
  return v;
}

export async function publishById(type: Publishable, id: string) {
  const actor = await requireRole("admin");
  const workbench =
    type === "course"
      ? await db.course.findUnique({ where: { id }, select: { ownerId: true } })
      : type === "job"
        ? await db.job.findUnique({ where: { id }, select: { ownerId: true } })
        : null;
  if ((type === "course" || type === "job") && workbench?.ownerId) {
    if (!(await reviewWorkbenchContent(type, id, "approved", actor.id)))
      throw new Error("仅可审核通过符合发布条件的待审内容");
    revalidateType(type, id);
    return;
  }
  await publishContent(db as never, type, id, actor.id);
  revalidateType(type, id);
}

export async function archiveById(type: Publishable, id: string) {
  const actor = await requireRole("admin");
  await archiveContent(db as never, type, id, actor.id);
  revalidateType(type, id);
}

export async function reviewApplicationAction(
  id: string,
  decision: "approved" | "rejected" | "needs_info",
  note?: string,
  slotCategory?: SlotCategory | null,
) {
  const actor = await requireRole("admin");
  const result = await reviewApplication(db, id, decision, note, actor.id, slotCategory);
  revalidatePath("/admin/applications");
  revalidatePath("/admin");
  revalidatePath("/admin/takedowns");
  revalidatePath("/influencers");
  revalidatePath("/recruits");
  if (result.recruitId) revalidatePath(`/recruits/${result.recruitId}`);
  revalidatePath("/");
}

// ---- 内容创建（P0-4：5 类补齐；公告修正 P0-3）----

// 公告分类：只接受 scope=announcement 的分类；空值表示不挂分类。
async function announcementCategoryIdOf(formData: FormData): Promise<string | null> {
  const v = String(formData.get("categoryId") ?? "").trim();
  if (!v) return null;
  const category = await db.category.findUnique({ where: { id: v } });
  if (!category || category.scope !== "announcement") throw new Error("公告分类不存在");
  return v;
}

export async function createAnnouncement(formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "标题");
  const sourceUrl = reqStr(formData, "sourceUrl", "公告 sourceUrl（原文链接）");
  const sampleId = replaceSampleIdOf(formData);
  const data = {
    title,
    summary: String(formData.get("summary") ?? ""),
    body: String(formData.get("body") ?? ""),
    source: String(formData.get("source") ?? "待发布"),
    sourceUrl,
    publishedAt: new Date(),
    categoryId: await announcementCategoryIdOf(formData),
    tags: [],
    audience: [],
    isSample: isSampleOf(formData),
  };
  if (sampleId) {
    await db.$transaction(async (tx) => {
      await consumeReplaceSample(tx as never, "announcement", sampleId, actor.id);
      await tx.announcement.create({ data });
    });
  } else {
    await db.announcement.create({ data });
  }
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "announcement.create",
      targetType: "announcement",
      targetId: title,
    },
  });
  revalidateType("announcement");
}

export async function createCourse(formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "标题");
  const categoryId = reqStr(formData, "categoryId", "课程分类");
  const category = await db.category.findUnique({ where: { id: categoryId } });
  if (!category || category.scope !== "course") throw new Error("课程分类不存在");
  const difficulty = String(formData.get("difficulty") ?? "beginner");
  if (!["beginner", "intermediate", "advanced"].includes(difficulty)) throw new Error("非法难度");
  const source = String(formData.get("source") ?? "external") || "external";
  if (!["owned", "external", "licensed"].includes(source)) throw new Error("非法来源类型");
  const summary = String(formData.get("summary") ?? "");
  assertPublicText("课程标题", title);
  assertPublicText("课程简介", summary);
  const sampleId = replaceSampleIdOf(formData);
  const cover = formData.get("cover");
  const coverUrl =
    cover instanceof File && cover.size > 0
      ? await savePublicImage("covers", actor.id, cover)
      : null;
  const data = {
    title,
    summary,
    categoryId,
    difficulty: difficulty as never,
    teacher: String(formData.get("teacher") ?? "") || null,
    source: source as never,
    sourceUrl: String(formData.get("sourceUrl") ?? "") || null,
    coverUrl,
    durationMin: formData.get("durationMin")
      ? parseInt(String(formData.get("durationMin")), 10) || null
      : null,
    isSample: isSampleOf(formData),
  };
  if (sampleId) {
    await db.$transaction(async (tx) => {
      await consumeReplaceSample(tx as never, "course", sampleId, actor.id);
      await tx.course.create({ data });
    });
  } else {
    await db.course.create({ data });
  }
  await db.auditLog.create({
    data: { userId: actor.id, action: "course.create", targetType: "course", targetId: title },
  });
  revalidateType("course");
}

export async function createCreator(formData: FormData) {
  const actor = await requireRole("admin");
  const name = reqStr(formData, "name", "博主姓名");
  const homeUrl = reqStr(formData, "homeUrl", "原平台账号主页链接");
  const platform = String(formData.get("platform") ?? "xiaohongshu");
  if (!["douyin", "xiaohongshu", "shipinhao"].includes(platform)) throw new Error("非法平台");
  const sampleId = replaceSampleIdOf(formData);
  const data = {
    name,
    platform: platform as never,
    track: String(formData.get("track") ?? "") || null,
    bio: String(formData.get("bio") ?? "") || null,
    homeUrl,
    featuredTitle: String(formData.get("featuredTitle") ?? "") || null,
    featuredUrl: String(formData.get("featuredUrl") ?? "") || null,
    isSample: isSampleOf(formData),
  };
  if (sampleId) {
    await db.$transaction(async (tx) => {
      await consumeReplaceSample(tx as never, "creator", sampleId, actor.id);
      await tx.creator.create({ data });
    });
  } else {
    await db.creator.create({ data });
  }
  await db.auditLog.create({
    data: { userId: actor.id, action: "creator.create", targetType: "creator", targetId: name },
  });
  revalidateType("creator");
}

export async function createInfluencer(formData: FormData) {
  const actor = await requireRole("admin");
  const name = reqStr(formData, "name", "达人账号名");
  const platform = String(formData.get("platform") ?? "xiaohongshu");
  if (!["douyin", "xiaohongshu", "shipinhao"].includes(platform)) throw new Error("非法平台");
  const track = String(formData.get("track") ?? "");
  if (!["meiye", "meizhuang", "lvyou", "shenghuo"].includes(track)) throw new Error("非法赛道");
  // 注意：Influencer 模型无 isSample 字段（种子达人均为正式内容），故无示例/替换流程。
  const data = {
    name,
    platform: platform as never,
    track: track as never,
    city: String(formData.get("city") ?? "") || null,
    followerText: String(formData.get("followerText") ?? "") || null,
    workTitle: String(formData.get("workTitle") ?? "") || null,
    workUrl: String(formData.get("workUrl") ?? "") || null,
    isDirectLink: formData.get("isDirectLink") === "on",
    tags: parseCreatorTags(formData.getAll("tags")) as never,
    amateur: formData.get("amateur") === "on",
    status: "draft" as never,
  };
  await db.influencer.create({ data });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "influencer.create",
      targetType: "influencer",
      targetId: name,
    },
  });
  revalidateType("influencer");
}

export async function createJob(formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "岗位标题");
  const category = String(formData.get("category") ?? "");
  if (!["yunying", "neirong", "xiaoyuan"].includes(category)) throw new Error("非法岗位类别");
  const headcount = parseInt(String(formData.get("headcount") ?? "1"), 10);
  if (!Number.isFinite(headcount) || headcount < 1) throw new Error("招聘人数须 ≥ 1");
  const sampleId = replaceSampleIdOf(formData);
  const data = {
    title,
    category: category as never,
    headcount,
    location: String(formData.get("location") ?? "").trim(),
    jobType: String(formData.get("jobType") ?? ""),
    experience: String(formData.get("experience") ?? ""),
    hourlyPay: payOrNull(formData.get("hourlyPay")),
    monthlyPay: payOrNull(formData.get("monthlyPay")),
    requirements: String(formData.get("requirements") ?? ""),
    applyMethod: String(formData.get("applyMethod") ?? ""),
    isSample: isSampleOf(formData),
  };
  if (sampleId) {
    await db.$transaction(async (tx) => {
      await consumeReplaceSample(tx as never, "job", sampleId, actor.id);
      await tx.job.create({ data });
    });
  } else {
    await db.job.create({ data });
  }
  await db.auditLog.create({
    data: { userId: actor.id, action: "job.create", targetType: "job", targetId: title },
  });
  revalidateType("job");
}

export async function createRecruit(formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "招募标题");
  const city = reqStr(formData, "city", "城市");
  const place = reqStr(formData, "place", "地点");
  const eventAtRaw = String(formData.get("eventAt") ?? "");
  const eventAt = new Date(eventAtRaw);
  if (!eventAtRaw || Number.isNaN(eventAt.getTime())) throw new Error("活动时间格式不正确");
  const need = (key: string) => {
    const n = parseInt(String(formData.get(key) ?? "0"), 10);
    if (!Number.isFinite(n) || n < 0) throw new Error(`名额 ${key} 须 ≥ 0`);
    return n;
  };
  const sampleId = replaceSampleIdOf(formData);
  const data = {
    title,
    city,
    place,
    eventAt,
    content: String(formData.get("content") ?? ""),
    needCamera: need("needCamera"),
    needLive: need("needLive"),
    needNote: need("needNote"),
    needAmateur: need("needAmateur"),
    feePerPerson: formData.get("feePerPerson")
      ? parseInt(String(formData.get("feePerPerson")), 10) || null
      : null,
    isSample: isSampleOf(formData),
  };
  if (sampleId) {
    await db.$transaction(async (tx) => {
      await consumeReplaceSample(tx as never, "recruit", sampleId, actor.id);
      await tx.recruit.create({ data });
    });
  } else {
    await db.recruit.create({ data });
  }
  await db.auditLog.create({
    data: { userId: actor.id, action: "recruit.create", targetType: "recruit", targetId: title },
  });
  revalidateType("recruit");
}

// ---- 内容编辑（P0-4）：只改白名单字段；isSample 与 got_* 一律不经此改 ----

export async function updateAnnouncement(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "标题");
  const sourceUrl = reqStr(formData, "sourceUrl", "公告 sourceUrl（原文链接）");
  await db.announcement.update({
    where: { id },
    data: {
      title,
      summary: optStr(formData, "summary"),
      body: optStr(formData, "body"),
      source: optStr(formData, "source"),
      sourceUrl,
      // 表单带 categoryId 才改分类（空值=清除）；没带则保持原值。
      ...(formData.has("categoryId")
        ? { categoryId: await announcementCategoryIdOf(formData) }
        : {}),
    },
  });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "announcement.update",
      targetType: "announcement",
      targetId: id,
    },
  });
  revalidateType("announcement", id);
}

export async function updateCourse(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "标题");
  assertPublicText("课程标题", title);
  const summary = optStr(formData, "summary");
  if (summary !== undefined) assertPublicText("课程简介", summary);
  const categoryId = optStr(formData, "categoryId");
  if (categoryId) {
    const category = await db.category.findUnique({ where: { id: categoryId } });
    if (!category || category.scope !== "course") throw new Error("课程分类不存在");
  }
  const difficulty = optStr(formData, "difficulty");
  if (difficulty !== undefined && !["beginner", "intermediate", "advanced"].includes(difficulty))
    throw new Error("非法难度");
  const source = optStr(formData, "source");
  if (source !== undefined && !["owned", "external", "licensed"].includes(source))
    throw new Error("非法来源类型");
  const cover = formData.get("cover");
  const coverUrl =
    cover instanceof File && cover.size > 0
      ? await savePublicImage("covers", actor.id, cover)
      : undefined;
  await db.course.update({
    where: { id },
    data: {
      title,
      summary,
      categoryId,
      difficulty: difficulty as never,
      source: source as never,
      coverUrl,
      teacher: optNullStr(formData, "teacher"),
      sourceUrl: optNullStr(formData, "sourceUrl"),
      durationMin: formData.has("durationMin")
        ? parseInt(String(formData.get("durationMin")), 10) || null
        : undefined,
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "course.update", targetType: "course", targetId: id },
  });
  revalidateType("course", id);
}

/** 课时：新增/编辑/删除/上下移，均需 admin 权限并留审计。 */
export async function createLesson(courseId: string, formData: FormData) {
  const actor = await requireRole("admin");
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true } });
  if (!course) throw new Error("课程不存在");
  const title = reqStr(formData, "title", "课时标题");
  const content = String(formData.get("content") ?? "");
  assertPublicText("课时标题", title);
  assertPublicText("课时内容", content);
  const last = await db.lesson.findFirst({
    where: { courseId },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  await db.lesson.create({
    data: {
      courseId,
      order: (last?.order ?? 0) + 1,
      title,
      content: content.trim() || null,
      videoUrl: String(formData.get("videoUrl") ?? "").trim() || null,
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "lesson.create", targetType: "course", targetId: courseId },
  });
  revalidateType("course", courseId);
}

export async function updateLesson(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const lesson = await db.lesson.findUnique({ where: { id } });
  if (!lesson) throw new Error("课时不存在");
  const title = reqStr(formData, "title", "课时标题");
  const content = String(formData.get("content") ?? "");
  assertPublicText("课时标题", title);
  assertPublicText("课时内容", content);
  await db.lesson.update({
    where: { id },
    data: {
      title,
      content: content.trim() || null,
      videoUrl: String(formData.get("videoUrl") ?? "").trim() || null,
    },
  });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "lesson.update",
      targetType: "course",
      targetId: lesson.courseId,
    },
  });
  revalidateType("course", lesson.courseId);
}

export async function deleteLesson(id: string) {
  const actor = await requireRole("admin");
  const lesson = await db.lesson.findUnique({ where: { id } });
  if (!lesson) return;
  await db.lesson.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "lesson.delete",
      targetType: "course",
      targetId: lesson.courseId,
    },
  });
  revalidateType("course", lesson.courseId);
}

export async function moveLesson(id: string, dir: "up" | "down") {
  const actor = await requireRole("admin");
  const lesson = await db.lesson.findUnique({ where: { id } });
  if (!lesson) return;
  const neighbor = await db.lesson.findFirst({
    where: {
      courseId: lesson.courseId,
      order: dir === "up" ? { lt: lesson.order } : { gt: lesson.order },
    },
    orderBy: { order: dir === "up" ? "desc" : "asc" },
  });
  if (!neighbor) return;
  await db.$transaction([
    db.lesson.update({ where: { id: lesson.id }, data: { order: neighbor.order } }),
    db.lesson.update({ where: { id: neighbor.id }, data: { order: lesson.order } }),
  ]);
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "lesson.reorder",
      targetType: "course",
      targetId: lesson.courseId,
    },
  });
  revalidateType("course", lesson.courseId);
}

export async function updateCreator(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const name = reqStr(formData, "name", "博主姓名");
  const homeUrl = reqStr(formData, "homeUrl", "原平台账号主页链接");
  await db.creator.update({
    where: { id },
    data: {
      name,
      track: optNullStr(formData, "track"),
      bio: optNullStr(formData, "bio"),
      homeUrl,
      featuredTitle: optNullStr(formData, "featuredTitle"),
      featuredUrl: optNullStr(formData, "featuredUrl"),
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "creator.update", targetType: "creator", targetId: id },
  });
  revalidateType("creator");
}

export async function updateInfluencer(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const name = reqStr(formData, "name", "达人账号名");
  await db.influencer.update({
    where: { id },
    data: {
      name,
      city: optNullStr(formData, "city"),
      followerText: optNullStr(formData, "followerText"),
      workTitle: optNullStr(formData, "workTitle"),
      workUrl: optNullStr(formData, "workUrl"),
      tags: parseCreatorTags(formData.getAll("tags")) as never,
      amateur: formData.get("amateur") === "on",
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "influencer.update", targetType: "influencer", targetId: id },
  });
  revalidateType("influencer");
}

export async function updateJob(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const title = reqStr(formData, "title", "岗位标题");
  const headcount = parseInt(String(formData.get("headcount") ?? "1"), 10);
  if (!Number.isFinite(headcount) || headcount < 1) throw new Error("招聘人数须 ≥ 1");
  await db.job.update({
    where: { id },
    data: {
      title,
      headcount,
      location: optStr(formData, "location"),
      jobType: optStr(formData, "jobType"),
      experience: optStr(formData, "experience"),
      hourlyPay: formData.has("hourlyPay") ? payOrNull(formData.get("hourlyPay")) : undefined,
      monthlyPay: formData.has("monthlyPay") ? payOrNull(formData.get("monthlyPay")) : undefined,
      requirements: optStr(formData, "requirements"),
      applyMethod: optStr(formData, "applyMethod"),
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "job.update", targetType: "job", targetId: id },
  });
  revalidateType("job");
}

export async function updateRecruit(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  if (Object.keys(Object.fromEntries(formData.entries())).some((k) => k.startsWith("got"))) {
    throw new Error("got_* 计数不许手改，只读");
  }
  const title = reqStr(formData, "title", "招募标题");
  const need = (key: string): number | undefined => {
    if (!formData.has(key)) return undefined;
    const n = parseInt(String(formData.get(key) ?? "0"), 10);
    if (!Number.isFinite(n) || n < 0) throw new Error(`名额 ${key} 须 ≥ 0`);
    return n;
  };
  await db.recruit.update({
    where: { id },
    data: {
      title,
      city: optStr(formData, "city"),
      place: optStr(formData, "place"),
      content: optStr(formData, "content"),
      needCamera: need("needCamera"),
      needLive: need("needLive"),
      needNote: need("needNote"),
      needAmateur: need("needAmateur"),
      feePerPerson: formData.has("feePerPerson")
        ? parseInt(String(formData.get("feePerPerson")), 10) || null
        : undefined,
    },
  });
  await db.auditLog.create({
    data: { userId: actor.id, action: "recruit.update", targetType: "recruit", targetId: id },
  });
  revalidateType("recruit", id);
}

export async function deleteContent(type: Publishable, id: string) {
  const actor = await requireRole("admin");
  // 运行时白名单：type 来自客户端，TS 类型在运行时不存在；不在 TYPE_PATHS 内的
  // 一律拒绝，防普通 admin 构造 type="user"/"auditLog" 越权删除（2026-11-17 代码审查 Critical）。
  if (!(type in TYPE_PATHS)) throw new Error("非法类型");
  const model = (
    db as unknown as Record<string, { delete: (a: { where: { id: string } }) => Promise<unknown> }>
  )[type];
  await model.delete({ where: { id } });
  await db.auditLog.create({
    data: { userId: actor.id, action: `${type}.delete`, targetType: type, targetId: id },
  });
  revalidateType(type, id);
}

// 招募状态流转：got_* 计数（gotCamera/gotLive/gotNote/gotAmateur）不许经此改——任何含 got_* 字段的提交一律拒绝。
export async function updateRecruitStatus(
  id: string,
  status: string,
  extra?: Record<string, unknown>,
) {
  const actor = await requireRole("admin");
  if (extra && Object.keys(extra).some((k) => k.startsWith("got"))) {
    throw new Error("got_* 计数不许手改，只读");
  }
  if (!["open", "closing_soon", "full"].includes(status)) throw new Error("非法招募状态");
  await db.recruit.update({ where: { id }, data: { status: status as never } });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "recruit.status",
      targetType: "recruit",
      targetId: id,
      detail: status,
    },
  });
  revalidatePath("/recruits");
  revalidatePath(`/recruits/${id}`);
  revalidatePath("/");
}

// 下架申请标记已处理（P1-12）：写一条 takedown.resolved 审计，后台待办据此判定已处理。
export async function resolveTakedown(targetType: string, targetId: string, note?: string) {
  const actor = await requireRole("admin");
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "takedown.resolved",
      targetType,
      targetId,
      detail: note ?? null,
    },
  });
  revalidatePath("/admin/takedowns");
}

async function assertNotLastSuperAdmin(targetId: string) {
  const target = await db.user.findUnique({ where: { id: targetId } });
  if (!target) throw new Error("用户不存在");
  if (target.role === "super_admin" && target.status === "active") {
    const count = await db.user.count({ where: { role: "super_admin", status: "active" } });
    if (count <= 1) throw new Error("不能停用/降级最后一个 super_admin，须先指定接替人");
  }
  return target;
}

export async function setUserRole(userId: string, role: string, confirmSelf = false) {
  const actor = await requireRole("super_admin");
  if (!["member", "agent_admin", "admin", "super_admin"].includes(role))
    throw new Error("非法角色");
  if (userId === actor.id && !confirmSelf) throw new Error("改自己角色须二次确认");
  // P1-16：降级最后一个 super_admin（包括改自己）须先有接替人
  if (role !== "super_admin") await assertNotLastSuperAdmin(userId);
  await db.user.update({ where: { id: userId }, data: { role: role as never } });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "user.setRole",
      targetType: "user",
      targetId: userId,
      detail: role,
    },
  });
}

export async function suspendUser(userId: string) {
  const actor = await requireRole("super_admin");
  // P1-16：不许停用自己，不许停用最后一个 super_admin
  if (userId === actor.id) throw new Error("不能停用自己的账号");
  await assertNotLastSuperAdmin(userId);
  const target = await db.user.findUnique({ where: { id: userId } });
  if (target?.status === "suspended") throw new Error("该用户已停用");
  await db.user.update({ where: { id: userId }, data: { status: "suspended" } });
  await db.auditLog.create({
    data: { userId: actor.id, action: "user.suspend", targetType: "user", targetId: userId },
  });
}

// ---- 首页轮播（2026-11-10）：最多 5 张启用；图片存 public/carousel/ ----

export async function createCarouselSlide(formData: FormData) {
  const actor = await requireRole("admin");
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) throw new Error("请上传图片");
  const alt = String(formData.get("alt") ?? "");
  const sort = parseInt(String(formData.get("sort") ?? "0"), 10) || 0;
  const isActive = formData.get("isActive") === "on";
  if (isActive) await assertCanActivate(db as never);
  const imageUrl = await saveCarouselFile(file);
  try {
    const row = await db.carouselSlide.create({ data: { imageUrl, alt, sort, isActive } });
    await db.auditLog.create({
      data: {
        userId: actor.id,
        action: "carousel.create",
        targetType: "carouselSlide",
        targetId: row.id,
      },
    });
  } catch (e) {
    await deleteCarouselSlideFile(imageUrl);
    throw e;
  }
  revalidatePath("/");
  revalidatePath("/admin/carousel");
}

export async function updateCarouselSlide(id: string, formData: FormData) {
  const actor = await requireRole("admin");
  const isActive = formData.has("isActive") ? formData.get("isActive") === "on" : undefined;
  if (isActive === true) await assertCanActivate(db as never, id);
  await db.carouselSlide.update({
    where: { id },
    data: {
      alt: optStr(formData, "alt"),
      sort: formData.has("sort") ? parseInt(String(formData.get("sort")), 10) || 0 : undefined,
      isActive,
    },
  });
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "carousel.update",
      targetType: "carouselSlide",
      targetId: id,
    },
  });
  revalidatePath("/");
  revalidatePath("/admin/carousel");
}

export async function deleteCarouselSlide(id: string) {
  const actor = await requireRole("admin");
  const row = await db.carouselSlide.findUnique({ where: { id } });
  if (!row) throw new Error("轮播图不存在");
  await db.carouselSlide.delete({ where: { id } });
  await deleteCarouselSlideFile(row.imageUrl);
  await db.auditLog.create({
    data: {
      userId: actor.id,
      action: "carousel.delete",
      targetType: "carouselSlide",
      targetId: id,
    },
  });
  revalidatePath("/");
  revalidatePath("/admin/carousel");
}
