import { pngBytes } from "./fixtures/png";
import { randomInt, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { db } from "../src/lib/db";
import { signJwt } from "../src/lib/auth-context";
import * as admin from "../src/actions/admin";
import { reviewVerification } from "../src/actions/verification";
import { GET as courses } from "../src/app/api/v1/courses/route";
import { GET as course } from "../src/app/api/v1/courses/[id]/route";
import { GET as announcements } from "../src/app/api/v1/announcements/route";
import { GET as announcement } from "../src/app/api/v1/announcements/[id]/route";
import { GET as influencers } from "../src/app/api/v1/influencers/route";
import { GET as influencer } from "../src/app/api/v1/influencers/[id]/route";
import { GET as recruits } from "../src/app/api/v1/recruits/route";
import { GET as recruit } from "../src/app/api/v1/recruits/[id]/route";
import { GET as jobs } from "../src/app/api/v1/jobs/route";
import { GET as job } from "../src/app/api/v1/jobs/[id]/route";
import { GET as me } from "../src/app/api/v1/me/route";
import { GET as adminReviews } from "../src/app/api/v1/admin/reviews/route";
import { POST as apply } from "../src/app/api/v1/applications/route";
import { POST as uploadVerification } from "../src/app/api/v1/verification/files/route";
import { POST as verification } from "../src/app/api/v1/verification/route";
import {
  GET as learning,
  PATCH as saveLearning,
} from "../src/app/api/v1/courses/[id]/learning/route";
import { GET as messages, PATCH as markRead } from "../src/app/api/v1/messages/route";
import { POST as wechat } from "../src/app/api/v1/auth/wechat/mini-login/route";
import { POST as smsSend } from "../src/app/api/v1/auth/sms/send/route";
import { POST as smsLogin } from "../src/app/api/v1/auth/login/sms/route";
import { PATCH as profile } from "../src/app/api/v1/user/profile/route";
import { POST as avatar } from "../src/app/api/v1/user/avatar/route";

const actor = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/auth", () => ({ requireRole: async () => actor }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/uploads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/uploads")>()),
  savePublicImage: async (dir: string) => `/${dir}/t4-fixture.png`,
}));

const tag = "T4-" + randomUUID();
const secret = "t4-test-key";
const phone = "19" + String(randomInt(0, 1e9)).padStart(9, "0");
const card = "320000" + String(randomInt(0, 1e12)).padStart(12, "0");
let student: string, creator: string, other: string, uploads: string;
const token = (id: string, sid = "device-a", ttl?: number) =>
  signJwt({ sub: id, sid }, secret, ttl);
function req(
  path = "",
  auth?: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
) {
  return new Request("http://localhost/api/v1/" + path, {
    method,
    headers: {
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const png = () => new File([pngBytes], "test.png", { type: "image/png" });
function form(obj: Record<string, string | File>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(obj)) fd.set(key, value);
  return fd;
}
const fileReq = (auth: string, fields: Record<string, string | File>) =>
  new Request("http://localhost/upload", {
    method: "POST",
    headers: { authorization: `Bearer ${auth}` },
    body: form(fields),
  });
async function data(response: Response) {
  const json = await response.json();
  expect(response.status, JSON.stringify(json)).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(json.code).toBe(0);
  return json.data;
}
const application = {
  city: tag,
  track: "meiye",
  tags: ["note"],
  contact: "wx-fixture / 13900000000",
  accountName: tag,
  accountUrl: "https://www.xiaohongshu.com/user/profile/t4",
};

beforeAll(async () => {
  uploads = await mkdtemp(join(tmpdir(), "aibvt-t4-"));
  vi.stubEnv("UPLOAD_DIR", uploads);
  vi.stubEnv("NEXTAUTH_SECRET", secret);
  actor.id = (
    await db.user.create({ data: { email: tag + "-admin@test.local", role: "admin" } })
  ).id;
  student = (
    await db.user.create({ data: { email: tag + "-student@test.local", memberType: "student" } })
  ).id;
  creator = (
    await db.user.create({
      data: {
        email: tag + "-creator@test.local",
        memberType: "creator",
        verification: {
          create: {
            realName: "达人",
            status: "approved",
            memberType: "creator",
            phone: "13900000000",
            idCardNo: "fixture",
          },
        },
      },
    })
  ).id;
  other = (await db.user.create({ data: { email: tag + "-other@test.local" } })).id;
});

afterAll(async () => {
  const userId = { in: [actor.id, student, creator, other].filter(Boolean) };
  await db.creatorContract.deleteMany({ where: { userId } });
  await db.application.deleteMany({ where: { userId } });
  await db.verification.deleteMany({ where: { userId } });
  await db.auditLog.deleteMany({ where: { userId } });
  const title = { startsWith: tag };
  await db.course.deleteMany({ where: { title } });
  await db.category.deleteMany({ where: { name: title } });
  await db.announcement.deleteMany({ where: { title } });
  await db.recruit.deleteMany({ where: { title } });
  await db.job.deleteMany({ where: { title } });
  await db.influencer.deleteMany({ where: { name: title } });
  await db.user.deleteMany({ where: { OR: [{ id: userId }, { phone }] } });
  await db.smsCode.deleteMany({ where: { phone } });
  if (uploads) await rm(uploads, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await db.$disconnect();
});

test("后台课程草稿、发布、编辑封面分类及课时、下架即时同步", async () => {
  const [a, b] = await Promise.all(
    ["甲", "乙"].map((suffix) =>
      db.category.create({ data: { scope: "course", name: tag + suffix } }),
    ),
  );
  const title = tag + "课程";
  await admin.createCourse(form({ title, categoryId: a.id }));
  const { id } = await db.course.findFirstOrThrow({ where: { title } });
  const query = req("courses?q=" + tag);
  expect((await data(await courses(query))).items).toEqual([]);
  expect((await course(req(), ctx(id))).status).toBe(404);
  await admin.publishById("course", id);
  expect((await data(await courses(query))).items).toMatchObject([{ title, categoryName: a.name }]);
  await admin.updateCourse(
    id,
    form({ title: title + "新", categoryId: b.id, cover: png(), difficulty: "advanced" }),
  );
  await admin.createLesson(id, form({ title: "新增课时", content: "课时内容" }));
  const detail = await data(await course(req(), ctx(id)));
  expect(detail).toMatchObject({
    title: title + "新",
    categoryName: b.name,
    coverUrl: "/covers/t4-fixture.png",
    lessons: [{ title: "新增课时" }],
  });
  expect((await data(await courses(req(`courses?categoryId=${a.id}`)))).items).toEqual([]);
  expect(
    (await data(await courses(req(`courses?categoryId=${b.id}&difficulty=advanced`)))).items,
  ).toMatchObject([{ id, coverUrl: detail.coverUrl }]);
  await admin.deleteLesson(detail.lessons[0].id);
  expect((await data(await course(req(), ctx(id)))).lessons).toEqual([]);
  await admin.archiveById("course", id);
  expect((await data(await courses(query))).items).toEqual([]);
  expect((await course(req(), ctx(id))).status).toBe(404);
});

test("后台公告发布、详情、归档即时同步", async () => {
  const title = tag + "公告";
  await admin.createAnnouncement(
    form({ title, body: "正文", sourceUrl: "https://example.test/news" }),
  );
  const { id } = await db.announcement.findFirstOrThrow({ where: { title } });
  const visible = async () =>
    (await data(await announcements(req("announcements?pageSize=50")))).items.some(
      (v: { id: string }) => v.id === id,
    );
  expect(await visible()).toBe(false);
  await admin.publishById("announcement", id);
  expect(await visible()).toBe(true);
  expect(await data(await announcement(req(), ctx(id)))).toMatchObject({ title, body: "正文" });
  await admin.archiveById("announcement", id);
  expect(await visible()).toBe(false);
  expect((await announcement(req(), ctx(id))).status).toBe(404);
});

test("后台达人新增、编辑、隐藏；三个服务端筛选、分页及素人过滤", async () => {
  const city = tag + "城";
  const find = (page: number, filters = "") =>
    influencers(
      req(`influencers?city=${encodeURIComponent(city)}&pageSize=1&page=${page}${filters}`),
    ).then(data);
  const ids: string[] = [];
  for (const [suffix, platform, track, amateur] of [
    ["甲", "douyin", "meiye", ""],
    ["乙", "xiaohongshu", "lvyou", ""],
    ["素人", "douyin", "meiye", "on"],
  ]) {
    const name = tag + suffix;
    await admin.createInfluencer(
      form({ name, platform, track, city, amateur, followerText: "2万" }),
    );
    const { id } = await db.influencer.findFirstOrThrow({ where: { name } });
    expect((await influencer(req(), ctx(id))).status).toBe(404);
    await admin.publishById("influencer", id);
    ids.push(id);
  }
  const first = await find(1),
    second = await find(2);
  expect(first.total).toBe(2);
  expect([first.items[0].id, second.items[0].id].sort()).toEqual(ids.slice(0, 2).sort());
  expect((await find(1, "&track=meiye&platform=douyin")).items).toMatchObject([
    { id: ids[0], followerText: "2万" },
  ]);
  expect((await find(1, "&track=lvyou&platform=douyin")).items).toEqual([]);
  expect((await influencer(req(), ctx(ids[2]))).status).toBe(404);
  await admin.updateInfluencer(ids[0], form({ name: tag + "已修改", city: tag + "新城" }));
  expect((await find(1)).total).toBe(1);
  expect(await data(await influencer(req(), ctx(ids[0])))).toMatchObject({ name: tag + "已修改" });
  await admin.archiveById("influencer", ids[0]);
  expect((await influencer(req(), ctx(ids[0]))).status).toBe(404);
});

test("后台招募发布、详情、名额原子置满与并发/丢响应重试幂等", async () => {
  const title = tag + "招募";
  await admin.createRecruit(
    form({ title, city: tag, place: "学校", eventAt: "2099-01-01", needNote: "1" }),
  );
  const { id } = await db.recruit.findFirstOrThrow({ where: { title } });
  await admin.publishById("recruit", id);
  expect(await data(await recruit(req(), ctx(id)))).toMatchObject({
    status: "open",
    canApply: true,
    gotNote: 0,
  });
  const entry = await db.application.create({
    data: {
      userId: creator,
      city: tag,
      track: "meiye",
      contact: application.contact,
      status: "approved",
    },
  });
  await db.creatorContract.create({
    data: {
      userId: creator,
      applicationId: entry.id,
      realName: "达人",
      maskedIdCard: "3200**********0000",
      contentSnapshot: "测试",
      templateVersion: "t4",
      status: "SIGNED",
    },
  });
  expect(
    (await apply(req("applications", token(creator), { ...application, recruitId: "missing" })))
      .status,
  ).toBe(400);
  expect(
    (
      await apply(
        req("applications", token(creator), { ...application, recruitId: id, contact: "123" }),
      )
    ).status,
  ).toBe(400);
  const submit = (user: string) =>
    apply(req("applications", token(user), { ...application, recruitId: id }));
  const [one, two] = await Promise.all([submit(creator), submit(creator)]).then((rs) =>
    Promise.all(rs.map(data)),
  );
  expect(two.id).toBe(one.id);
  await admin.reviewApplicationAction(one.id, "approved", undefined, "note");
  expect(await data(await recruit(req(), ctx(id)))).toMatchObject({
    status: "full",
    canApply: false,
    gotNote: 1,
  });
  expect((await data(await recruits(req("recruits?pageSize=100")))).items).toEqual(
    expect.arrayContaining([expect.objectContaining({ id, status: "full" })]),
  );
  expect(await data(await submit(creator))).toMatchObject({ id: one.id, status: "approved" });
  expect((await submit(other)).status).toBe(400);
  expect(await db.application.count({ where: { userId: creator, recruitId: id } })).toBe(1);
});

test("后台岗位发布、修改及下架后列表与详情同步", async () => {
  const title = tag + "岗位";
  await admin.createJob(form({ title, category: "yunying", location: "杭州" }));
  const { id } = await db.job.findFirstOrThrow({ where: { title } });
  const live = async () =>
    (await data(await jobs(req("jobs?pageSize=100")))).items.find(
      (v: { id: string }) => v.id === id,
    );
  expect(await live()).toBeUndefined();
  await admin.publishById("job", id);
  expect(await live()).toMatchObject({ title, location: "杭州" });
  await admin.updateJob(
    id,
    form({
      title: title + "改",
      location: "上海",
      requirements: "岗位要求",
      applyMethod: "联系企业",
    }),
  );
  expect(await live()).toMatchObject({ title: title + "改", location: "上海" });
  expect(await data(await job(req(), ctx(id)))).toMatchObject({
    requirements: "岗位要求",
    applyMethod: "联系企业",
  });
  await admin.archiveById("job", id);
  expect(await live()).toBeUndefined();
  expect((await job(req(), ctx(id))).status).toBe(404);
});

test("小程序实名与报名提交后沿用同一 token 连续回读五态，身份证 JSON 不回显原号", async () => {
  const auth = token(student);
  const my = () => me(req("me", auth)).then(data);
  async function submitIdentity() {
    const uploaded = await data(
      await uploadVerification(fileReq(auth, { field: "studentCard", file: png() })),
    );
    await data(
      await verification(
        req("verification", auth, {
          memberType: "creator",
          realName: "测试用户",
          phone: "13900000000",
          idCardNo: card,
          school: "学校",
          files: { studentCard: uploaded.path },
        }),
      ),
    );
  }
  expect(await my()).toMatchObject({ verification: null, applications: [] });
  await submitIdentity();
  const { id } = await db.verification.findUniqueOrThrow({ where: { userId: student } });
  let enrollment = await data(await apply(req("applications", auth, application)));
  expect(await my()).toMatchObject({
    verification: { status: "pending" },
    applications: [{ id: enrollment.id, status: "pending" }],
  });
  expect(await reviewVerification(id, "needs_info", "请确认 " + card, actor.id)).toMatchObject({
    ok: true,
  });
  await admin.reviewApplicationAction(enrollment.id, "needs_info", "请补作品，注意遮挡 " + card);
  const returned = await my();
  expect(returned).toMatchObject({
    verification: { status: "needs_info" },
    applications: [{ status: "needs_info" }],
  });
  expect(JSON.stringify(returned)).not.toContain(card);
  expect(JSON.stringify(returned)).not.toContain("idCardNo");
  const queue = await data(
    await adminReviews(req("admin/reviews?kind=application", token(actor.id))),
  );
  expect(queue.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: enrollment.id, reviewNote: expect.stringContaining("****") }),
    ]),
  );
  expect(JSON.stringify(queue)).not.toContain(card);
  await submitIdentity();
  expect(await reviewVerification(id, "rejected", "资料不符", actor.id)).toMatchObject({
    ok: true,
  });
  await admin.reviewApplicationAction(enrollment.id, "rejected", "作品不符");
  expect(await my()).toMatchObject({
    verification: { status: "rejected" },
    applications: [{ status: "rejected" }],
  });
  await submitIdentity();
  expect(await reviewVerification(id, "approved", undefined, actor.id)).toMatchObject({ ok: true });
  enrollment = await data(await apply(req("applications", auth, application)));
  await admin.reviewApplicationAction(enrollment.id, "approved");
  expect(await my()).toMatchObject({
    verification: { status: "approved" },
    applications: expect.arrayContaining([
      expect.objectContaining({ id: enrollment.id, status: "approved" }),
    ]),
  });
});

test("两台设备的新会话回读笔记、已完成课时、消息已读；隔离其他账号", async () => {
  const category = await db.category.create({ data: { name: tag + "云学习", scope: "course" } });
  const row = await db.course.create({
    data: {
      title: tag + "云学习",
      summary: "",
      categoryId: category.id,
      status: "published",
      lessons: { create: { title: "课时", order: 1 } },
    },
    include: { lessons: true },
  });
  const id = row.lessons[0].id;
  const a = token(other),
    b = token(other, "device-b"),
    stranger = token(creator);
  const read = (auth: string) => learning(req("learning", auth), ctx(row.id)).then(data);
  const patch = (auth: string, body: unknown) =>
    saveLearning(req("learning", auth, body, "PATCH"), ctx(row.id));
  const write = (auth: string, body: unknown) => patch(auth, body).then(data);
  const original = (await read(b)).items[0];
  const edit = { lessonId: id, note: "设备甲的笔记", noteHash: original.noteHash };
  expect(await write(a, edit)).toMatchObject({ note: edit.note });
  expect((await patch(b, { ...edit, note: "设备乙的旧草稿" })).status).toBe(409);
  expect(await write(a, edit)).toMatchObject({ note: edit.note }); // 保存成功但响应丢失后可重试。
  await write(a, { lessonId: id, completed: true });
  expect((await read(b)).items).toEqual([
    expect.objectContaining({ lessonId: id, note: "设备甲的笔记", completed: true }),
  ]);
  expect(await write(b, { lessonId: id, note: "旧缓存", importNote: true })).toMatchObject({
    note: "设备甲的笔记",
  });
  expect((await read(stranger)).items).toEqual([
    expect.objectContaining({ lessonId: id, note: null, completed: false }),
  ]);
  expect(await data(await me(req("me", b)))).toMatchObject({ completedLessons: 1 });
  expect((await learning(req("learning", token(other, "expired", -1)), ctx(row.id))).status).toBe(
    401,
  );
  expect(
    (
      await saveLearning(
        req("learning", a, { ...edit, note: "wrong course" }, "PATCH"),
        ctx("wrong"),
      )
    ).status,
  ).toBe(404);

  const pending = await data(await apply(req("applications", a, application)));
  const inbox = (auth: string) => messages(req("messages", auth)).then(data);
  const notice = (await inbox(a)).applications.find(
    (item: { id: string }) => item.id === pending.id,
  );
  expect(notice.read).toBe(false);
  const { messageId, version } = notice;
  expect((await markRead(req("messages", stranger, { messageId, version }, "PATCH"))).status).toBe(
    404,
  );
  expect(await data(await markRead(req("messages", a, { messageId, version }, "PATCH")))).toEqual({
    read: true,
  });
  expect((await inbox(b)).applications).toMatchObject([{ messageId, read: true }]);
  await admin.reviewApplicationAction(pending.id, "needs_info", "新审核意见");
  expect((await inbox(b)).applications).toMatchObject([
    { messageId, status: "needs_info", read: false },
  ]);
});

test("短信并发频控；微信手机号合并及重复登录不覆盖手动保存昵称头像", async () => {
  const send = () => smsSend(req("auth/sms/send", undefined, { phone }));
  expect((await Promise.all([send(), send()])).map((r) => r.status).sort()).toEqual([200, 429]);
  const otp = await db.smsCode.findFirstOrThrow({ where: { phone } });
  const login = await data(
    await smsLogin(req("auth/login/sms", undefined, { phone, code: otp.code })),
  );
  await data(await profile(req("user/profile", login.token, { nickname: "手动保存" }, "PATCH")));
  const saved = await data(await avatar(fileReq(login.token, { file: png() })));
  for (const key of ["WECHAT_APPID", "WECHAT_SECRET", "WECHAT_ACCESS_TOKEN"])
    vi.stubEnv(key, "t4-mock");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/sns/jscode2session"))
        return Response.json({ openid: tag, unionid: tag + "-union" });
      if (url.includes("/getuserphonenumber"))
        return Response.json({ phone_info: { purePhoneNumber: phone } });
      throw Error("只允许本地微信替身");
    }),
  );
  for (const attempt of [1, 2]) {
    const next = await data(
      await wechat(
        req("auth/wechat/mini-login", undefined, {
          loginCode: "login-" + attempt,
          phoneCode: "phone-" + attempt,
          nickname: "覆盖失败",
          avatarUrl: "https://example.test/replace.png",
        }),
      ),
    );
    expect(next.user).toMatchObject({
      id: login.user.id,
      nickname: "手动保存",
      avatarUrl: saved.url,
    });
    expect(await data(await me(req("me", next.token)))).toMatchObject({
      nickname: "手动保存",
      avatarUrl: saved.url,
    });
  }
  expect(await db.user.count({ where: { phone } })).toBe(1);
});
