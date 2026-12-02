import { pngBytes } from "./fixtures/png";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { MemberType, Role, VerifyStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { signJwt } from "@/lib/auth-context";
import { saveVerificationFile } from "@/lib/uploads";
import * as courses from "@/app/api/v1/teacher/courses/route";
import * as videos from "@/app/api/v1/teacher/videos/route";
import * as jobs from "@/app/api/v1/merchant/jobs/route";
import * as recruits from "@/app/api/v1/merchant/recruits/route";
import * as queue from "@/app/api/v1/agent/verifications/route";
import * as agentDesk from "@/app/api/v1/agent/workbench/route";
import * as admin from "@/app/api/v1/admin/reviews/route";
import * as contracts from "@/app/api/v1/admin/creator-contracts/route";
import * as playback from "@/app/api/v1/courses/[id]/playback/[lessonId]/route";
import { listJobs } from "@/lib/public-api";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const webSession = vi.hoisted(() =>
  vi.fn<() => Promise<{ user: { id: string; role: string } } | null>>(async () => null),
);
vi.mock("@/lib/auth", () => ({ auth: webSession }));

const secret = "isolated-workbench-regression";
const ids: string[] = [];
let uploadDir = "";
let categoryId = "";
let teacher: string, otherTeacher: string, merchant: string, agent: string, otherAgent: string;
let administrator: string,
  superAdmin: string,
  member: string,
  suspended: string,
  agentWithoutIdentity: string;
const origin = "http://localhost/api/v1/";
const CHUNK = 1024 ** 2;

async function user(role: Role, memberType: MemberType, status?: VerifyStatus) {
  const row = await db.user.create({ data: { role, memberType, city: "同一城市" } });
  ids.push(row.id);
  if (status) await identity(row.id, memberType, status);
  return row.id;
}

function identity(
  userId: string,
  memberType: MemberType,
  status: VerifyStatus,
  assignedAgentId?: string,
) {
  return db.verification.create({
    data: {
      userId,
      memberType,
      status,
      assignedAgentId,
      realName: "核实资料",
      phone: "13900000000",
      idCardNo: "fixture",
    },
  });
}

function req(
  route: string,
  id?: string,
  method = "GET",
  data?: object | Uint8Array,
  flags: Record<string, string> = {},
  role = "super_admin",
) {
  const headers = {
    ...(id ? { Authorization: "Bearer " + signJwt({ sub: id, role }, secret) } : {}),
    "Content-Type": "application/json",
    ...flags,
  };
  const body =
    data instanceof Uint8Array
      ? new Uint8Array(data)
      : data === undefined
        ? undefined
        : JSON.stringify(data);
  return new Request(origin + route, { method, headers, body });
}

const payload = async (response: Response, status = 200) => {
  expect(response.status, await response.clone().text()).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const json = await response.json();
  expect(json.code).toBe(0);
  return json.data;
};

const recruitForm = {
  title: "真实招募测试",
  city: "同一城市",
  place: "校园",
  eventAt: "2027-12-01T10:00:00+08:00",
  content: "内容合作",
  needNote: 1,
  feePerPerson: 80,
};
const jobForm = {
  title: "校园编辑岗位",
  category: "xiaoyuan",
  headcount: 2,
  location: "校园",
  requirements: "编辑校园新闻",
  applyMethod: "投递至招聘邮箱",
  hourlyPay: 40,
  monthlyPay: 3000,
};
const decision = (id: string, kind = "identity") => ({ id, kind, decision: "approved" });
const revise = (id: string) => ({ id, decision: "rejected", note: "材料模糊" });

describe.skipIf(process.env.AIBVT_DATABASE_TESTS !== "1")("T3 真写入与权限矩阵", () => {
  beforeAll(async () => {
    vi.stubEnv("NEXTAUTH_SECRET", secret);
    vi.stubEnv("OSS_ACCESS_KEY_ID", "");
    uploadDir = await mkdtemp(path.join(tmpdir(), "aibvt-t3-"));
    vi.stubEnv("UPLOAD_DIR", uploadDir);
    categoryId = (await db.category.create({ data: { scope: "course", name: "回归用分类" } })).id;
    teacher = await user("member", "creator", "approved");
    otherTeacher = await user("member", "creator", "approved");
    merchant = await user("member", "merchant", "approved");
    agent = await user("agent_admin", "agent", "approved");
    otherAgent = await user("agent_admin", "agent", "approved");
    await db.user.update({ where: { id: agent }, data: { agentTier: "yellow" } });
    administrator = await user("admin", "student");
    superAdmin = await user("super_admin", "student");
    member = await user("member", "student");
    agentWithoutIdentity = await user("agent_admin", "agent", "pending");
    suspended = await user("admin", "student");
    await db.user.update({ where: { id: suspended }, data: { status: "suspended" } });
  });

  afterAll(async () => {
    try {
      await db.creatorContract.deleteMany({ where: { userId: { in: ids } } });
      await db.application.deleteMany({ where: { userId: { in: ids } } });
      await db.course.deleteMany({ where: { ownerId: { in: ids } } });
      await db.job.deleteMany({ where: { ownerId: { in: ids } } });
      await db.recruit.deleteMany({ where: { ownerId: { in: ids } } });
      await db.verification.deleteMany({ where: { userId: { in: ids } } });
      await db.auditLog.deleteMany({ where: { userId: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: ids } } });
      if (categoryId) await db.category.delete({ where: { id: categoryId } });
    } finally {
      await db.$disconnect();
      if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
      vi.unstubAllEnvs();
    }
  });

  test("普通、已停用及专业账号不能访问管理 API；后台只相信数据库角色", async () => {
    for (const actor of [
      undefined,
      member,
      teacher,
      merchant,
      agent,
      agentWithoutIdentity,
      suspended,
    ]) {
      expect((await admin.GET(req("admin/reviews?kind=identity", actor))).status).toBe(403);
      expect(
        (
          await admin.PATCH(
            req("admin/reviews", actor, "PATCH", { ...decision("unknown"), role: "admin" }),
          )
        ).status,
      ).toBe(403);
      expect((await contracts.GET(req("admin/creator-contracts", actor))).status).toBe(403);
    }
    for (const actor of [administrator, superAdmin]) {
      expect(
        (await admin.GET(req("admin/reviews?kind=identity", actor, "GET", undefined, {}, "member")))
          .status,
      ).toBe(200);
    }
    expect((await courses.GET(req("teacher/courses", member))).status).toBe(403);
    expect((await courses.GET(req("teacher/courses", administrator))).status).toBe(403);
    expect((await videos.POST(req("teacher/videos", merchant, "POST", {}))).status).toBe(403);
    expect((await jobs.GET(req("merchant/jobs", agent))).status).toBe(403);
    expect((await agentDesk.GET(req("agent/workbench", agentWithoutIdentity))).status).toBe(403);
  });

  test("老师分片真上传、断点重传、空挂载、草稿和课时提审；他人不能读写", async () => {
    const source = await readFile("tests/fixtures/t3-video.mp4");
    // Add a valid MP4 free box to force more than one chunk.
    const free = Buffer.alloc(CHUNK);
    free.writeUInt32BE(free.length);
    free.write("free", 4);
    const clip = Buffer.concat([source, free]);
    const title = "剪辑 · “A/B” #进阶? + % 📹";
    expect(
      (
        await videos.POST(
          req("teacher/videos", teacher, "POST", { title, size: 2 * 1024 ** 3 + 1 }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await videos.POST(req("teacher/videos", teacher, "POST", { title: "提成100元", size: 1 })))
        .status,
    ).toBe(400);
    const { id } = await payload(
      await videos.POST(req("teacher/videos", teacher, "POST", { title, size: clip.length })),
      201,
    );
    const send = (offset: number, data: Uint8Array | object, complete = false, actor = teacher) =>
      videos.PATCH(
        req("teacher/videos", actor, "PATCH", data, {
          "x-video-id": id,
          "x-video-offset": String(offset),
          ...(complete ? { "x-video-complete": "1" } : {}),
        }),
      );
    expect((await videos.GET(req("teacher/videos?id=" + id, otherTeacher))).status).toBe(403);
    expect((await send(0, clip.subarray(0, CHUNK), false, otherTeacher)).status).toBe(403);
    expect((await send(0, clip.subarray(0, 32))).status).toBe(400);
    expect(await payload(await videos.GET(req("teacher/videos?id=" + id, teacher)))).toMatchObject({
      offset: 0,
      complete: false,
    });
    expect(await payload(await send(0, clip.subarray(0, CHUNK)))).toMatchObject({ offset: CHUNK });
    expect(await payload(await send(0, clip.subarray(0, CHUNK)))).toMatchObject({ offset: CHUNK });
    expect((await send(clip.length, {}, true)).status).toBe(409);
    expect(await payload(await videos.GET(req("teacher/videos?id=" + id, teacher)))).toMatchObject({
      offset: CHUNK,
      complete: false,
    });
    await payload(await send(CHUNK, clip.subarray(CHUNK)));
    expect(await payload(await send(clip.length, {}, true))).toMatchObject({ complete: true });
    expect(await payload(await send(clip.length, {}, true))).toMatchObject({ complete: true });
    expect(await readFile(path.join(uploadDir, "videos", id + ".mp4"))).toEqual(clip);
    expect(await payload(await courses.GET(req("teacher/courses", teacher)))).toMatchObject({
      videos: [{ id, title }],
    });

    const saveDraft = (actor: string, courseTitle = title) =>
      courses.POST(
        req("teacher/courses", actor, "POST", {
          action: "save",
          title: courseTitle,
          summary: "课程作业说明",
          categoryId,
        }),
      );
    expect((await saveDraft(teacher, "课程收费￥100")).status).toBe(400);
    const { id: courseId } = await payload(await saveDraft(teacher), 201);
    const { id: otherId } = await payload(await saveDraft(otherTeacher), 201);
    expect((await courses.GET(req("teacher/courses?id=" + courseId, otherTeacher))).status).toBe(
      403,
    );
    const attach = (actor: string, target: string) =>
      courses.POST(
        req("teacher/courses", actor, "POST", { action: "attach", id: target, title, videoId: id }),
      );
    expect((await attach(otherTeacher, courseId)).status).toBe(403);
    expect((await attach(otherTeacher, otherId)).status).toBe(403);
    const submit = () =>
      courses.POST(req("teacher/courses", teacher, "POST", { action: "submit", id: courseId }));
    expect((await submit()).status).toBe(400);
    await payload(await attach(teacher, courseId));
    expect(await payload(await courses.GET(req("teacher/courses", teacher)))).toMatchObject({
      videos: [],
    });
    await payload(await submit());
    expect(
      await db.course.findUniqueOrThrow({ where: { id: courseId }, include: { lessons: true } }),
    ).toMatchObject({
      title,
      reviewStatus: "pending",
      status: "draft",
      ownerId: teacher,
      lessons: [{ title, order: 1, videoUrl: "/api/v1/admin/videos/" + id }],
    });
    expect((await attach(teacher, courseId)).status).toBe(409);
    const row = await db.lesson.findFirstOrThrow({ where: { courseId } });
    const route = `courses/${courseId}/playback/${row.id}`;
    const context = { params: Promise.resolve({ id: courseId, lessonId: row.id }) };
    expect((await playback.POST(req(route + "?preview=1", teacher, "POST"), context)).status).toBe(
      403,
    );
    expect((await playback.POST(req(route, member, "POST"), context)).status).toBe(403);
    const { playbackUrl } = await payload(
      await playback.POST(req(route + "?preview=1", administrator, "POST"), context),
    );
    const range = await playback.GET(
      req(playbackUrl.slice(8), undefined, "GET", undefined, { Range: "bytes=4-7" }),
      context,
    );
    expect(range.status).toBe(206);
    expect(await range.text()).toBe("ftyp");
    await payload(
      await admin.PATCH(req("admin/reviews", administrator, "PATCH", decision(courseId, "course"))),
    );
    expect((await db.course.findUniqueOrThrow({ where: { id: courseId } })).status).toBe(
      "published",
    );
    expect((await playback.GET(req(playbackUrl.slice(8)), context)).status).toBe(403);
  });

  test("企业状态逐项拒写；真实招募保留费用，真实岗位只有审核后公开", async () => {
    for (const actor of [
      member,
      teacher,
      await user("member", "merchant"),
      await user("member", "merchant", "pending"),
      await user("member", "merchant", "rejected"),
      await user("member", "merchant", "needs_info"),
    ]) {
      expect(
        (await recruits.POST(req("merchant/recruits", actor, "POST", recruitForm))).status,
      ).toBe(403);
      expect((await jobs.POST(req("merchant/jobs", actor, "POST", jobForm))).status).toBe(403);
      expect(await db.recruit.count({ where: { ownerId: actor } })).toBe(0);
      expect(await db.job.count({ where: { ownerId: actor } })).toBe(0);
    }
    const mismatched = await user("member", "merchant");
    await identity(mismatched, "creator", "approved");
    expect((await jobs.POST(req("merchant/jobs", mismatched, "POST", jobForm))).status).toBe(403);
    expect(
      (await recruits.POST(req("merchant/recruits", mismatched, "POST", recruitForm))).status,
    ).toBe(403);
    expect(
      (
        await recruits.POST(
          req("merchant/recruits", merchant, "POST", { ...recruitForm, content: "佣金10元" }),
        )
      ).status,
    ).toBe(400);
    const { id: recruitId } = await payload(
      await recruits.POST(req("merchant/recruits", merchant, "POST", recruitForm)),
      201,
    );
    expect(await db.recruit.findUniqueOrThrow({ where: { id: recruitId } })).toMatchObject({
      ownerId: merchant,
      feePerPerson: 80,
      status: "open",
    });
    const { id: jobId } = await payload(
      await jobs.POST(req("merchant/jobs", merchant, "POST", jobForm)),
      201,
    );
    expect(await db.job.findUniqueOrThrow({ where: { id: jobId } })).toMatchObject({
      ownerId: merchant,
      reviewStatus: "pending",
      status: "draft",
    });
    expect((await listJobs()).items.some((item) => item.id === jobId)).toBe(false);
    await payload(
      await admin.PATCH(req("admin/reviews", superAdmin, "PATCH", decision(jobId, "job"))),
    );
    expect((await listJobs()).items.find((item) => item.id === jobId)).toMatchObject({
      hourlyPay: 40,
      monthlyPay: 3000,
    });
    expect(
      (await admin.PATCH(req("admin/reviews", superAdmin, "PATCH", decision(jobId, "job")))).status,
    ).toBe(409);
  });

  test("代理只能列出、直读材料及审核明确指派的申请，撤销后立即 403", async () => {
    const allowed = await identity(await user("member", "creator"), "creator", "pending", agent);
    const unrelated = await identity(await user("member", "merchant"), "merchant", "pending");
    const different = await identity(
      await user("member", "merchant"),
      "merchant",
      "pending",
      otherAgent,
    );
    const anotherAgent = await identity(await user("member", "agent"), "agent", "pending", agent);
    const bytes = pngBytes;
    const file = await saveVerificationFile(
      allowed.userId,
      "idFront",
      new File([bytes], "fixture.png", { type: "image/png" }),
    );
    await db.verification.update({ where: { id: allowed.id }, data: { idFrontFile: file } });
    const api = "agent/verifications";
    const check = (actor: string, id: string) => queue.PATCH(req(api, actor, "PATCH", revise(id)));
    const rows = await payload(await queue.GET(req(api, agent)));
    expect(rows.items.map((row: { id: string }) => row.id)).toEqual([allowed.id]);
    expect(rows.items[0]).not.toHaveProperty("phone");
    expect(rows.items[0]).not.toHaveProperty("idFrontFile");
    const material = await queue.GET(req(api + "?id=" + allowed.id + "&file=idFrontFile", agent));
    expect(material.status).toBe(200);
    expect(new Uint8Array(await material.arrayBuffer())).toEqual(bytes);
    for (const row of [unrelated, different, anotherAgent]) {
      expect((await queue.GET(req(api + "?id=" + row.id, agent))).status).toBe(403);
      expect(
        (await queue.GET(req(api + "?id=" + row.id + "&file=idFrontFile", agent))).status,
      ).toBe(403);
      expect((await check(agent, row.id)).status).toBe(403);
      expect((await db.verification.findUniqueOrThrow({ where: { id: row.id } })).status).toBe(
        "pending",
      );
    }
    expect((await check(otherAgent, allowed.id)).status).toBe(403);
    expect((await check(agentWithoutIdentity, allowed.id)).status).toBe(403);
    await db.verification.update({
      where: { id: allowed.id },
      data: { assignedAgentId: otherAgent },
    });
    expect((await queue.GET(req(api + "?id=" + allowed.id, agent))).status).toBe(403);
    expect((await check(agent, allowed.id)).status).toBe(403);
    webSession.mockResolvedValue({ user: { id: agent, role: "super_admin" } });
    try {
      expect((await queue.GET(req(api + "?id=" + allowed.id))).status).toBe(403);
      expect((await queue.PATCH(req(api, undefined, "PATCH", revise(allowed.id)))).status).toBe(
        403,
      );
      webSession.mockResolvedValue({ user: { id: otherAgent, role: "member" } });
      expect((await queue.GET(req(api + "?id=" + allowed.id))).status).toBe(200);
      expect(
        await payload(await queue.PATCH(req(api, undefined, "PATCH", revise(allowed.id)))),
      ).toMatchObject({ status: "rejected" });
    } finally {
      webSession.mockResolvedValue(null);
    }
    expect(
      (await db.verification.findUniqueOrThrow({ where: { id: allowed.id } })).reviewedBy,
    ).toBe(otherAgent);
    expect(
      await db.auditLog.findFirst({
        where: { userId: otherAgent, targetId: allowed.id, action: "verification.review" },
      }),
    ).not.toBeNull();
    const talent = await db.influencer.create({
      data: {
        name: "真实姓名" + agent,
        platform: "xiaohongshu",
        track: "shenghuo",
        status: "published",
        workUrl: "https://example.invalid/talent",
        city: "作品地点",
      },
    });
    try {
      for (const [level, label] of [
        ["blue", "蓝V"],
        ["yellow", "黄V"],
        ["red", "红V"],
      ] as const) {
        await db.user.update({ where: { id: agent }, data: { agentTier: level } });
        const result = await payload(await agentDesk.GET(req("agent/workbench", agent)));
        expect(result).toMatchObject({ tier: label, status: "approved" });
        const card = result.talents.find(
          (item: { displayName: string }) => item.displayName === "真***",
        );
        expect(Object.keys(card).sort()).toEqual([
          "displayName",
          "key",
          "platform",
          "tags",
          "track",
        ]);
      }
    } finally {
      await db.influencer.delete({ where: { id: talent.id } });
    }
    const { id } = await payload(
      await recruits.POST(req("merchant/recruits", agent, "POST", recruitForm)),
      201,
    );
    expect((await db.recruit.findUniqueOrThrow({ where: { id } })).ownerId).toBe(agent);
  });

  test("管理员报名、身份写入及协议状态读取均连接数据库", async () => {
    const target = await user("member", "student");
    const pending = await identity(target, "merchant", "pending");
    await payload(
      await admin.PATCH(req("admin/reviews", administrator, "PATCH", decision(pending.id))),
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: target } })).memberType).toBe(
      "merchant",
    );
    const app = await db.application.create({
      data: { userId: target, city: "测试", track: "shenghuo", contact: "fixture" },
    });
    const input = { ...revise(app.id), kind: "application" };
    expect((await admin.PATCH(req("admin/reviews", member, "PATCH", input))).status).toBe(403);
    await payload(await admin.PATCH(req("admin/reviews", administrator, "PATCH", input)));
    expect(await db.application.findUniqueOrThrow({ where: { id: app.id } })).toMatchObject({
      status: "rejected",
      reviewNote: input.note,
    });
    const contract = await db.creatorContract.create({
      data: {
        userId: target,
        applicationId: app.id,
        templateVersion: "v1",
        contentSnapshot: "协议测试",
        realName: "测试",
        maskedIdCard: "****",
        status: "PENDING",
      },
    });
    const result = await payload(
      await contracts.GET(req("admin/creator-contracts", administrator)),
    );
    expect(result.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: contract.id, status: "PENDING" })]),
    );
  });
});
