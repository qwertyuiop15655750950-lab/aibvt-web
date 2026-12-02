import { pngBytes } from "./fixtures/png";
// P1-15：真实 Prisma 集成测试（跑在本地开发库上，数据全部带 int- 标记并清理）。
// 覆盖：6 种类型各一次发布 + 一次下架、示例拦截、并发报名名额不超、
// 账号名为空转 needs_info、注册后按邮箱关联申请。
// 注意：不用 mock——P0-1/P0-2 正是 mock 测不出的 bug。
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { archiveContent, publishContent } from "../src/lib/publish";
import { reviewApplication } from "../src/lib/review";
import { signup } from "../src/actions/auth";

// 注册会保存核实证件：指到临时目录，不写仓库 uploads/。
const TMP_INT = mkdtempSync(path.join(os.tmpdir(), "aibvt-int-"));
process.env.UPLOAD_DIR = TMP_INT;
const PNG_INT = pngBytes;

const TAG = `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
let adminId = "";

async function cleanup() {
  await db.auditLog.deleteMany({ where: { userId: adminId } }).catch(() => undefined);
  await db.creatorContract.deleteMany({ where: { user: { email: { contains: TAG } } } });
  await db.application
    .deleteMany({
      where: { OR: [{ email: { contains: TAG } }, { accountName: { contains: TAG } }] },
    })
    .catch(() => undefined);
  await db.influencer.deleteMany({ where: { name: { contains: TAG } } }).catch(() => undefined);
  await db.announcement.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.course.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.category.deleteMany({ where: { name: `${TAG}-分类` } });
  await db.creator.deleteMany({ where: { name: { contains: TAG } } }).catch(() => undefined);
  await db.job.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.recruit.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.verification
    .deleteMany({ where: { user: { email: { contains: TAG } } } })
    .catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG } } }).catch(() => undefined);
  rmSync(TMP_INT, { recursive: true, force: true });
}

beforeAll(async () => {
  const admin = await db.user.create({
    data: {
      email: `${TAG}@test.local`,
      passwordHash: "!",
      nickname: "集成测试管理员",
      role: "admin",
    },
  });
  adminId = admin.id;
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("真实库集成：发布 / 下架（P0-1/P0-2 回归）", () => {
  test("6 种类型各一次发布 + 一次下架，全部真实落库", async () => {
    const ann = await db.announcement.create({
      data: {
        title: `${TAG}-公告`,
        summary: "",
        body: "",
        source: "test",
        sourceUrl: "https://example.com/x",
        publishedAt: new Date(),
        status: "draft",
        isSample: false,
      },
    });
    const course = await db.course.create({
      data: {
        title: `${TAG}-课程`,
        summary: "",
        category: { create: { name: `${TAG}-分类`, scope: "course" } },
        status: "draft",
        isSample: false,
      },
    });
    const creator = await db.creator.create({
      data: {
        name: `${TAG}-博主`,
        platform: "xiaohongshu",
        homeUrl: "https://example.com",
        status: "draft",
        isSample: false,
      },
    });
    const job = await db.job.create({
      data: {
        title: `${TAG}-岗位`,
        category: "yunying",
        headcount: 1,
        requirements: "",
        applyMethod: "",
        status: "draft",
        isSample: false,
      },
    });
    const recruit = await db.recruit.create({
      data: {
        title: `${TAG}-招募`,
        city: "无锡",
        place: "test",
        eventAt: new Date(),
        content: "",
        status: "open",
        isSample: false,
      },
    });
    const influencer = await db.influencer.create({
      data: { name: `${TAG}-达人`, platform: "douyin", track: "meiye", status: "draft" },
    });

    // 发布：course/creator/influencer 无 publishedAt 字段（P0-1）；recruit 走 open 态（P0-2）
    await publishContent(db as never, "announcement", ann.id, adminId);
    await publishContent(db as never, "course", course.id, adminId);
    await publishContent(db as never, "creator", creator.id, adminId);
    await publishContent(db as never, "job", job.id, adminId);
    await publishContent(db as never, "recruit", recruit.id, adminId);
    await publishContent(db as never, "influencer", influencer.id, adminId);

    expect((await db.announcement.findUnique({ where: { id: ann.id } }))?.status).toBe("published");
    expect((await db.course.findUnique({ where: { id: course.id } }))?.status).toBe("published");
    expect((await db.creator.findUnique({ where: { id: creator.id } }))?.status).toBe("published");
    expect((await db.job.findUnique({ where: { id: job.id } }))?.status).toBe("published");
    expect((await db.recruit.findUnique({ where: { id: recruit.id } }))?.status).toBe("open");
    expect((await db.influencer.findUnique({ where: { id: influencer.id } }))?.status).toBe(
      "published",
    );

    // 下架：recruit 下架 → full；其余 → archived
    await archiveContent(db as never, "announcement", ann.id, adminId);
    await archiveContent(db as never, "course", course.id, adminId);
    await archiveContent(db as never, "creator", creator.id, adminId);
    await archiveContent(db as never, "job", job.id, adminId);
    await archiveContent(db as never, "recruit", recruit.id, adminId);
    await archiveContent(db as never, "influencer", influencer.id, adminId);

    expect((await db.announcement.findUnique({ where: { id: ann.id } }))?.status).toBe("archived");
    expect((await db.course.findUnique({ where: { id: course.id } }))?.status).toBe("archived");
    expect((await db.creator.findUnique({ where: { id: creator.id } }))?.status).toBe("archived");
    expect((await db.job.findUnique({ where: { id: job.id } }))?.status).toBe("archived");
    expect((await db.recruit.findUnique({ where: { id: recruit.id } }))?.status).toBe("full");
    expect((await db.influencer.findUnique({ where: { id: influencer.id } }))?.status).toBe(
      "archived",
    );
  }, 90_000);

  test("示例条目发布仍被拦截（P0-3 回归）", async () => {
    const sample = await db.announcement.create({
      data: {
        title: `${TAG}-示例`,
        summary: "",
        body: "",
        source: "test",
        sourceUrl: "https://example.com/x",
        publishedAt: new Date(),
        status: "draft",
        isSample: true,
      },
    });
    await expect(publishContent(db as never, "announcement", sample.id, adminId)).rejects.toThrow(
      /示例/,
    );
    expect((await db.announcement.findUnique({ where: { id: sample.id } }))?.status).toBe("draft");
  });
});

describe("真实库集成：招募名额（P0-7 回归）", () => {
  test("两个报名同时通过、名额只有 1 个：恰好一个成功，got 永不超 need，招满自动 full", async () => {
    const recruit = await db.recruit.create({
      data: {
        title: `${TAG}-并发招募`,
        city: "无锡",
        place: "test",
        eventAt: new Date(),
        content: "",
        needNote: 1,
        status: "open",
        isSample: false,
      },
    });
    const mkApp = async (suffix: string) => {
      const email = TAG + "-" + suffix + "@test.local";
      const identity = {
        realName: TAG,
        idCardNo: "3202**********1234",
        phone: "13000000000",
        memberType: "creator",
        status: "approved",
      } as const;
      const user = await db.user.create({
        data: { email, memberType: "creator", verification: { create: identity } },
      });
      const info = {
        userId: user.id,
        city: "无锡",
        track: "meiye",
        contact: "13800000000",
        email,
        accountName: TAG + "-并发-" + suffix,
        accountUrl: "https://www.xiaohongshu.com/user/test",
      } as const;
      const application = await db.application.create({ data: { ...info, status: "approved" } });
      await db.creatorContract.create({
        data: {
          userId: user.id,
          applicationId: application.id,
          realName: TAG,
          maskedIdCard: identity.idCardNo,
          contentSnapshot: "fixture",
          templateVersion: "fixture",
          status: "SIGNED",
        },
      });
      return db.application.create({ data: { ...info, recruitId: recruit.id } });
    };
    const [a1, a2] = await Promise.all([mkApp("a"), mkApp("b")]);
    const results = await Promise.allSettled([
      reviewApplication(db as never, a1.id, "approved", undefined, adminId, "note"),
      reviewApplication(db as never, a2.id, "approved", undefined, adminId, "note"),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok.length, failed.map((r) => String(r.reason)).join("\n")).toBe(1);
    expect(failed.length).toBe(1);
    expect(String(failed[0].reason?.message ?? failed[0].reason)).toMatch(/已招满/);
    const after = await db.recruit.findUnique({ where: { id: recruit.id } });
    expect(after?.gotNote).toBe(1);
    expect(after?.status).toBe("full");
    const influencers = await db.influencer.findMany({
      where: { name: { contains: `${TAG}-并发-` } },
    });
    expect(influencers.length).toBe(0); // 招募审核只占名额，达人档案由入驻审核创建。
    const apps = await db.application.findMany({
      where: { recruitId: recruit.id },
      select: { status: true },
    });
    expect(apps.map((a) => a.status).sort()).toEqual(["approved", "pending"]);
  });

  test("账号名为空：通过转 needs_info，不编造达人（P1-13 回归）", async () => {
    const app = await db.application.create({
      data: {
        city: "无锡",
        track: "meiye",
        contact: "13800000000",
        email: `${TAG}-noname@test.local`,
        accountName: null,
        accountUrl: "https://www.xiaohongshu.com/user/test",
        status: "pending",
      },
    });
    const out = await reviewApplication(db as never, app.id, "approved", undefined, adminId);
    expect(out.status).toBe("needs_info");
    expect(await db.influencer.findMany({ where: { name: "未命名达人" } })).toEqual([]);
  });
});

describe("真实库集成：注册关联申请（P1-9 回归）", () => {
  test("游客提交申请后用同一邮箱注册：申请自动关联到新账号", async () => {
    const email = `${TAG}-guest@test.local`;
    const app = await db.application.create({
      data: {
        city: "无锡",
        track: "meiye",
        contact: "13800000000",
        email,
        accountName: `${TAG}-游客`,
        status: "pending",
      },
    });
    const res = await signup({
      email,
      password: "longenough1",
      nickname: "集成测试",
      memberType: "creator",
      fields: {
        realName: `${TAG}学生`,
        phone: "13900000000",
        idCardNo: "320200200101011234",
        school: "江南大学",
        studentId: "2024000001",
      },
      files: {
        studentCard: new File([PNG_INT], "card.png", { type: "image/png" }),
        idFront: new File([PNG_INT], "front.png", { type: "image/png" }),
      },
    });
    expect(res.ok).toBe(true);
    const linked = await db.application.findUnique({ where: { id: app.id } });
    const user = await db.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    expect(linked?.userId).toBe(user?.id);
  });
});
