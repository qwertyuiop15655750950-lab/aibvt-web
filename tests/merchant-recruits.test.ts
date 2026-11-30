// Task 5: merchant-owned recruits — only an approved merchant may create
// or edit their own recruits; need/got headcounts are entered manually and
// got* must not exceed the matching need* (except when need is 0).
// Real Prisma integration tests against aibvt_test; rows are TAG-marked
// and cleaned up. The "frontend reads the same numbers" assertions reuse
// the exact read the public pages do: db.recruit.findUnique + recruitSummary.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { recruitSummary } from "../src/lib/recruit";
import { createMerchantRecruit, updateMerchantRecruit } from "../src/actions/merchant-recruits";

const TAG = `mrc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

let approvedA = "";
let approvedB = "";
let pendingM = "";
let noVerifM = "";
let approvedCreator = "";
let suspendedM = "";

async function mkUser(
  suffix: string,
  opts: { memberType?: "merchant" | "creator"; status?: "active" | "suspended"; verify?: "approved" | "pending" | null } = {},
) {
  const u = await db.user.create({
    data: {
      email: `${TAG}-${suffix}@test.local`,
      passwordHash: "!",
      role: "member",
      memberType: opts.memberType ?? null,
      status: opts.status ?? "active",
    },
  });
  if (opts.verify) {
    const isMerchant = opts.memberType === "merchant";
    await db.verification.create({
      data: {
        userId: u.id,
        memberType: opts.memberType ?? "merchant",
        status: opts.verify,
        realName: `${TAG}店主`,
        phone: "13800000000",
        idCardNo: "320200199001011234",
        ...(isMerchant
          ? { businessName: `${TAG}小店`, businessLicenseNo: "91320200MA12345678" }
          : { school: "江南大学", studentId: "2024000001" }),
      },
    });
  }
  return u.id;
}

async function mkOwnedRecruit(ownerId: string, overrides: Record<string, unknown> = {}) {
  return db.recruit.create({
    data: {
      title: `${TAG}-直建招募`,
      city: "无锡",
      place: "南长街",
      eventAt: new Date("2026-11-15T14:00:00+08:00"),
      content: "周末探店",
      needCamera: 2,
      gotCamera: 0,
      needLive: 1,
      gotLive: 0,
      needNote: 3,
      gotNote: 0,
      needAmateur: 0,
      gotAmateur: 0,
      feePerPerson: 200,
      status: "open",
      isSample: false,
      ownerId,
      ...overrides,
    },
  });
}

function recruitData(overrides: Record<string, unknown> = {}) {
  return {
    title: `${TAG}-招募`,
    city: "无锡",
    place: "南长街",
    eventAt: new Date("2026-11-15T14:00:00+08:00"),
    content: "周末探店",
    needCamera: 2,
    needLive: 1,
    needNote: 3,
    needAmateur: 0,
    gotCamera: 0,
    gotLive: 0,
    gotNote: 0,
    gotAmateur: 0,
    feePerPerson: 200,
    status: "open" as const,
    ...overrides,
  };
}

async function cleanup() {
  await db.recruit.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.verification
    .deleteMany({ where: { userId: { in: [approvedA, approvedB, pendingM, noVerifM, approvedCreator, suspendedM] } } })
    .catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG } } }).catch(() => undefined);
}

describe("createMerchantRecruit / updateMerchantRecruit", () => {
  beforeAll(async () => {
    approvedA = await mkUser("a", { memberType: "merchant", verify: "approved" });
    approvedB = await mkUser("b", { memberType: "merchant", verify: "approved" });
    pendingM = await mkUser("p", { memberType: "merchant", verify: "pending" });
    noVerifM = await mkUser("n", { memberType: "merchant", verify: null });
    approvedCreator = await mkUser("c", { memberType: "creator", verify: "approved" });
    suspendedM = await mkUser("s", { memberType: "merchant", status: "suspended", verify: "approved" });
  }, 60000);

  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  test("未核实商家（pending）创建应失败，不建招募", async () => {
    const r = await createMerchantRecruit(pendingM, recruitData());
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
    await expect(db.recruit.findMany({ where: { ownerId: pendingM } })).resolves.toHaveLength(0);
  });

  test("无核实记录的商家创建应失败", async () => {
    const r = await createMerchantRecruit(noVerifM, recruitData());
    expect(r.ok).toBe(false);
    await expect(db.recruit.findMany({ where: { ownerId: noVerifM } })).resolves.toHaveLength(0);
  });

  test("已核实达人（creator）创建应失败", async () => {
    const r = await createMerchantRecruit(approvedCreator, recruitData());
    expect(r.ok).toBe(false);
    await expect(db.recruit.findMany({ where: { ownerId: approvedCreator } })).resolves.toHaveLength(0);
  });

  test("停用的已核实商家创建应失败", async () => {
    const r = await createMerchantRecruit(suspendedM, recruitData());
    expect(r.ok).toBe(false);
    await expect(db.recruit.findMany({ where: { ownerId: suspendedM } })).resolves.toHaveLength(0);
  });

  test("gotCamera > needCamera 应失败，不建招募", async () => {
    const r = await createMerchantRecruit(approvedA, recruitData({ needCamera: 2, gotCamera: 3 }));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/已招|超过|need/i);
    await expect(db.recruit.findMany({ where: { ownerId: approvedA, title: `${TAG}-招募` } })).resolves.toHaveLength(0);
  });

  test("need 为 0 时 got 不受限（规则：为 0 的 need 除外）", async () => {
    const r = await createMerchantRecruit(approvedA, recruitData({ title: `${TAG}-零需招募`, needCamera: 0, gotCamera: 1 }));
    expect(r.ok).toBe(true);
    const row = r.id ? await db.recruit.findUnique({ where: { id: r.id } }) : null;
    expect(row?.needCamera).toBe(0);
    expect(row?.gotCamera).toBe(1);
  });

  test("本人创建成功：ownerId 为本人、非示例，前台读到的数字一致", async () => {
    const r = await createMerchantRecruit(approvedA, recruitData({ title: `${TAG}-自建招募` }));
    expect(r.ok).toBe(true);
    expect(r.id).toBeTruthy();
    const row = await db.recruit.findUnique({ where: { id: r.id! } });
    expect(row?.ownerId).toBe(approvedA);
    expect(row?.isSample).toBe(false);
    // 前台读法：findUnique + recruitSummary（与 /recruits/[id] 相同）
    const s = recruitSummary(row as never);
    expect(s.totalNeed).toBe(2 + 1 + 3 + 0);
    expect(s.totalGot).toBe(0);
    expect(s.remaining.camera).toBe(2);
    expect(s.feePerPerson).toBe(200);
  });

  test("本人改 got* 成功，前台读到的数字随之更新", async () => {
    const created = await createMerchantRecruit(approvedA, recruitData({ title: `${TAG}-改数招募` }));
    expect(created.ok).toBe(true);
    const r = await updateMerchantRecruit(approvedA, created.id!, { gotCamera: 1, gotNote: 2 });
    expect(r.ok).toBe(true);
    const row = await db.recruit.findUnique({ where: { id: created.id! } });
    const s = recruitSummary(row as never);
    expect(row?.gotCamera).toBe(1);
    expect(row?.gotNote).toBe(2);
    expect(s.totalGot).toBe(3);
    expect(s.remaining.camera).toBe(1);
    expect(s.remaining.note).toBe(1);
  });

  test("改他人招募应失败，数字保持不变", async () => {
    const owned = await mkOwnedRecruit(approvedA);
    const r = await updateMerchantRecruit(approvedB, owned.id, { gotCamera: 2 });
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
    const row = await db.recruit.findUnique({ where: { id: owned.id } });
    expect(row?.gotCamera).toBe(0);
    expect(row?.ownerId).toBe(approvedA);
  });

  test("把 need 改到低于已有 got 应失败（按合并后校验）", async () => {
    const owned = await mkOwnedRecruit(approvedA, { needCamera: 2, gotCamera: 2 });
    const r = await updateMerchantRecruit(approvedA, owned.id, { needCamera: 1 });
    expect(r.ok).toBe(false);
    const row = await db.recruit.findUnique({ where: { id: owned.id } });
    expect(row?.needCamera).toBe(2);
  });

  test("非法 status 应失败", async () => {
    const r = await createMerchantRecruit(approvedA, recruitData({ status: "banana" as never }));
    expect(r.ok).toBe(false);
  });

  test("不存在的招募 id 更新应失败", async () => {
    const r = await updateMerchantRecruit(approvedA, "cm0000000000000000000000", { gotCamera: 1 });
    expect(r.ok).toBe(false);
  });

  test("未核实商家改招募也应失败（先过核实门，再谈归属）", async () => {
    const owned = await mkOwnedRecruit(approvedA);
    const r = await updateMerchantRecruit(pendingM, owned.id, { gotCamera: 1 });
    expect(r.ok).toBe(false);
    const row = await db.recruit.findUnique({ where: { id: owned.id } });
    expect(row?.gotCamera).toBe(0);
  });
});

describe("Task 5 pages (source checks)", () => {
  const read = (p: string) => readFileSync(path.resolve(__dirname, `../${p}`), "utf-8");

  test("商家招募页存在：列表 + 新建/编辑表单，含四类 need/got、费用与状态", () => {
    const src = read("src/app/merchant/recruits/page.tsx");
    expect(src).toContain("createMerchantRecruit");
    expect(src).toContain("updateMerchantRecruit");
    for (const f of ["needCamera", "needLive", "needNote", "needAmateur", "gotCamera", "gotLive", "gotNote", "gotAmateur"]) {
      expect(src).toContain(f);
    }
    expect(src).toContain("feePerPerson");
    expect(src).toContain("closing_soon");
  });

  test("导航给已核实商家显示“我的招募”入口（客户端拉取，不动根布局以保 ISR）", () => {
    const nav = read("src/components/site-nav.tsx");
    expect(nav).toContain("/merchant/recruits");
    expect(nav).toContain("我的招募");
    expect(nav).toContain("/api/me/merchant-nav");
    const route = read("src/app/api/me/merchant-nav/route.ts");
    expect(route).toContain("approved");
    expect(route).toContain("merchant");
    // 根布局不调 auth()：公开页是 ISR（revalidate 3600），布局一旦读会话全站变动态
    expect(read("src/app/layout.tsx")).not.toContain("auth()");
  });

  test("admin 招募页每行显示归属商家邮箱（平台招募标明）", () => {
    const src = read("src/app/admin/recruits/page.tsx");
    expect(src).toContain("owner");
    expect(src).toContain("email");
  });
});
