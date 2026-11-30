// Task 6: 公告后台筛选、分页与分类。
// 真实 Prisma 集成测试（跑在 aibvt_test 上，数据全部带 ann- 标记并清理）。
// listAdminAnnouncements / listAnnouncementCategories 是 page.tsx 背后的查询
// helper；create/update 公告接受 categoryId 走带 mock 会话的 server action。
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

const sessionHolder = vi.hoisted(() => ({ session: null as { user?: { id?: string } } | null }));
// 注意：@/lib/auth 真实模块拉起 next-auth，在 vitest node 环境下解析 next/server
// 会失败，故整个 mock；requireRole 按真实语义重写（读会话 + 查库校验 status/role）。
vi.mock("@/lib/auth", () => ({
  auth: async () => sessionHolder.session,
  requireRole: async (role: "admin" | "super_admin") => {
    const session = sessionHolder.session;
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) throw new Error("未登录");
    const { db } = await import("@/lib/db");
    const { roleAllowed } = await import("@/lib/auth-helpers");
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== "active" || !roleAllowed(user.role, role)) throw new Error("无权限");
    return { id: user.id, role: user.role };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { createAnnouncement, updateAnnouncement } from "../src/actions/admin";
import { listAdminAnnouncements, listAnnouncementCategories } from "../src/lib/announcements";
import { db } from "../src/lib/db";

const TAG = `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
let adminId = "";
let annCatId = "";
let courseCatId = "";

async function cleanup() {
  await db.announcement.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.auditLog.deleteMany({ where: { targetId: { contains: TAG } } }).catch(() => undefined);
  await db.category.deleteMany({ where: { name: { contains: TAG } } }).catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG } } }).catch(() => undefined);
}

function annData(title: string, extra: Record<string, unknown> = {}) {
  return {
    title,
    summary: "测试摘要",
    body: "测试正文",
    source: "测试来源",
    sourceUrl: "https://example.com/test",
    publishedAt: new Date(),
    isSample: false,
    ...extra,
  };
}

beforeAll(async () => {
  const admin = await db.user.create({
    data: { email: `${TAG}-admin@test.local`, passwordHash: "!", nickname: "公告测试管理员", role: "admin" },
  });
  adminId = admin.id;
  const annCat = await db.category.create({ data: { name: `${TAG}-公告分类`, scope: "announcement" } });
  annCatId = annCat.id;
  const courseCat = await db.category.create({ data: { name: `${TAG}-课程分类`, scope: "course" } });
  courseCatId = courseCat.id;
  // 27 条种子：22 条草稿（21 条无分类 + 1 条挂公告分类）、
  // 2 条含关键词的已发布 + 2 条挂公告分类的已发布 + 1 条已下架。
  // createMany 批量写：并行跑全量时逐条 create 会超过 beforeAll 默认 10s 上限。
  const seed: NonNullable<Parameters<typeof db.announcement.createMany>[0]>["data"] = [];
  for (let i = 1; i <= 21; i++) {
    seed.push(annData(`${TAG}-草稿-${String(i).padStart(2, "0")}`, { status: "draft" }));
  }
  seed.push(annData(`${TAG}-分类-草稿`, { status: "draft", categoryId: annCatId }));
  seed.push(annData(`${TAG}关键词-甲`, { status: "published" }));
  seed.push(annData(`${TAG}关键词-乙`, { status: "published" }));
  seed.push(annData(`${TAG}-分类-甲`, { status: "published", categoryId: annCatId }));
  seed.push(annData(`${TAG}-分类-乙`, { status: "published", categoryId: annCatId }));
  seed.push(annData(`${TAG}-已下架`, { status: "archived" }));
  await db.announcement.createMany({ data: seed });
}, 60000);

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
}, 60000);

describe("listAdminAnnouncements 筛选与分页", () => {
  test("status=draft 只返回草稿", async () => {
    const r = await listAdminAnnouncements({ status: "draft", q: TAG });
    expect(r.total).toBe(22);
    expect(r.items.length).toBe(20);
    expect(r.items.every((i) => i.status === "draft")).toBe(true);
  });

  test("q 按标题模糊匹配，只返回含该词的标题", async () => {
    const r = await listAdminAnnouncements({ q: `${TAG}关键词` });
    expect(r.total).toBe(2);
    expect(r.items.map((i) => i.title).sort()).toEqual([`${TAG}关键词-甲`, `${TAG}关键词-乙`].sort());
  });

  test("第 2 页与第 1 页不重叠，筛选后总数与列表一致", async () => {
    const p1 = await listAdminAnnouncements({ status: "draft", q: TAG, page: 1 });
    const p2 = await listAdminAnnouncements({ status: "draft", q: TAG, page: 2 });
    expect(p1.total).toBe(22);
    expect(p1.items.length).toBe(20);
    expect(p2.items.length).toBe(2);
    const ids1 = new Set(p1.items.map((i) => i.id));
    expect(p2.items.every((i) => !ids1.has(i.id))).toBe(true);
    expect(p1.totalPages).toBe(2);
  });

  test("页码越界时回到第 1 页", async () => {
    const r = await listAdminAnnouncements({ q: TAG, page: 99 });
    expect(r.page).toBe(1);
    expect(r.total).toBe(27);
    expect(r.items.length).toBe(20);
  });

  test("小数页码 ?page=1.5 按第 1 页处理", async () => {
    const r = await listAdminAnnouncements({ q: `${TAG}-草稿`, page: "1.5" });
    expect(r.page).toBe(1);
    expect(r.total).toBe(21);
    expect(r.items.length).toBe(20);
    const r2 = await listAdminAnnouncements({ q: `${TAG}-草稿`, page: 1.5 });
    expect(r2.page).toBe(1);
    expect(r2.items.length).toBe(20);
  });

  test("categoryId 只返回该分类的公告", async () => {
    const r = await listAdminAnnouncements({ categoryId: annCatId });
    expect(r.total).toBe(3);
    expect(r.items.every((i) => i.categoryId === annCatId)).toBe(true);
  });

  test("非法 status 被忽略（返回全部）", async () => {
    const r = await listAdminAnnouncements({ status: "bogus", q: TAG });
    expect(r.total).toBe(27);
  });
});

describe("listAnnouncementCategories 分类下拉", () => {
  test("只含 scope=announcement 的分类，不含 scope=course", async () => {
    const cats = await listAnnouncementCategories();
    const ids = cats.map((c) => c.id);
    expect(ids).toContain(annCatId);
    expect(ids).not.toContain(courseCatId);
  });
});

describe("create/update 公告接受 categoryId", () => {
  test("createAnnouncement 带公告分类时存下 categoryId", async () => {
    sessionHolder.session = { user: { id: adminId } };
    const fd = new FormData();
    fd.set("title", `${TAG}-新建带分类`);
    fd.set("sourceUrl", "https://example.com/new");
    fd.set("categoryId", annCatId);
    await createAnnouncement(fd);
    const row = await db.announcement.findFirst({ where: { title: `${TAG}-新建带分类` } });
    expect(row).not.toBeNull();
    expect(row!.categoryId).toBe(annCatId);
  });

  test("createAnnouncement 带课程分类时拒绝", async () => {
    sessionHolder.session = { user: { id: adminId } };
    const fd = new FormData();
    fd.set("title", `${TAG}-新建错分类`);
    fd.set("sourceUrl", "https://example.com/new");
    fd.set("categoryId", courseCatId);
    await expect(createAnnouncement(fd)).rejects.toThrow("公告分类不存在");
  });

  test("updateAnnouncement 可改分类、清空分类、不传则不动", async () => {
    sessionHolder.session = { user: { id: adminId } };
    const row = await db.announcement.create({ data: annData(`${TAG}-待改分类`, { status: "draft" }) });
    const fd = new FormData();
    fd.set("title", `${TAG}-待改分类`);
    fd.set("sourceUrl", "https://example.com/x");
    fd.set("categoryId", annCatId);
    await updateAnnouncement(row.id, fd);
    expect((await db.announcement.findUnique({ where: { id: row.id } }))!.categoryId).toBe(annCatId);
    const fdClear = new FormData();
    fdClear.set("title", `${TAG}-待改分类`);
    fdClear.set("sourceUrl", "https://example.com/x");
    fdClear.set("categoryId", "");
    await updateAnnouncement(row.id, fdClear);
    expect((await db.announcement.findUnique({ where: { id: row.id } }))!.categoryId).toBeNull();
    const fdKeep = new FormData();
    fdKeep.set("title", `${TAG}-待改分类`);
    fdKeep.set("sourceUrl", "https://example.com/x");
    await updateAnnouncement(row.id, fdKeep);
    expect((await db.announcement.findUnique({ where: { id: row.id } }))!.categoryId).toBeNull();
  });
});

describe("后台公告页接线", () => {
  test("page.tsx 读 searchParams、渲染筛选表单与分页", async () => {
    const { readFileSync } = await import("node:fs");
    const { default: path } = await import("node:path");
    const src = readFileSync(path.resolve(__dirname, "../src/app/admin/announcements/page.tsx"), "utf-8");
    expect(src).toContain("searchParams");
    expect(src).toContain("listAdminAnnouncements");
    expect(src).toContain("listAnnouncementCategories");
    expect(src).toContain('name="status"');
    expect(src).toContain('name="categoryId"');
    expect(src).toContain('name="q"');
    expect(src).toContain("上一页");
    expect(src).toContain("下一页");
  });
});
