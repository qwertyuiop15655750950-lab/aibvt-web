import { pngBytes } from "./fixtures/png";
// Task 1 (member verification): Prisma schema — MemberType, Verification, Recruit.ownerId.
// 真实 Prisma 集成测试（跑在本地开发库上，数据全部带 vfy- 标记并清理）。
// 注意：测试文件放在 tests/（vitest include 为 tests/**/*.test.ts，
// src/lib/ 下的测试不会被收集，故不在 src/lib/verification.test.ts）。
import { randomInt } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { db } from "../src/lib/db";

// Fix wave 1: resubmitVerification 读会话（@/lib/auth）。真实模块在 vitest
// node 环境下解析 next/server 会失败，故整个 mock（与 tests/announcements.test.ts
// 同一做法）；sessionHolder 让各测试设定当前登录用户。
const sessionHolder = vi.hoisted(() => ({ session: null as { user?: { id?: string } } | null }));
vi.mock("@/lib/auth", () => ({
  auth: async () => sessionHolder.session,
}));

const TAG = `vfy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
let merchantId = "";
let creatorId = "";

async function cleanup() {
  await db.verification
    .deleteMany({ where: { userId: { in: [merchantId, creatorId] } } })
    .catch(() => undefined);
  await db.recruit.deleteMany({ where: { title: { contains: TAG } } }).catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG } } }).catch(() => undefined);
}

beforeAll(async () => {
  const merchant = await db.user.create({
    data: {
      email: `${TAG}-merchant@test.local`,
      passwordHash: "!",
      nickname: "核实测试商家",
      role: "member",
      memberType: "merchant",
    },
  });
  merchantId = merchant.id;
  const creator = await db.user.create({
    data: {
      email: `${TAG}-creator@test.local`,
      passwordHash: "!",
      nickname: "核实测试达人",
      role: "member",
      memberType: "creator",
    },
  });
  creatorId = creator.id;
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("MemberType / Verification / Recruit.ownerId", () => {
  test("schema 声明 MemberType 与 VerifyStatus 枚举", () => {
    const s = readFileSync(path.resolve(__dirname, "../prisma/schema.prisma"), "utf-8");
    expect(s).toContain("enum MemberType");
    expect(s).toMatch(/enum MemberType \{[\s\S]*?merchant[\s\S]*?creator/);
    expect(s).toMatch(/enum MemberType \{[\s\S]*?student[\s\S]*?agent/);
    expect(s).toMatch(/enum Role \{[\s\S]*?agent_admin/);
    expect(s).toContain("enum VerifyStatus");
    expect(s).toMatch(
      /enum VerifyStatus \{[\s\S]*?pending[\s\S]*?approved[\s\S]*?rejected[\s\S]*?needs_info/,
    );
    expect(s).toContain("model Verification {");
    expect(s).toMatch(/model User \{[\s\S]*?memberType\s+MemberType\?/);
    expect(s).toMatch(/model Recruit \{[\s\S]*?ownerId\s+String\?/);
  });

  test("Verification 可建一条 merchant 记录且 status 默认 pending", async () => {
    const v = await db.verification.create({
      data: {
        userId: merchantId,
        memberType: "merchant",
        realName: `${TAG}店主`,
        phone: "13800000000",
        idCardNo: "320200199001011234",
        businessName: `${TAG}小店`,
        businessLicenseNo: "91320200MA12345678",
        licenseFile: `verification/${merchantId}/license-1.jpg`,
        idFrontFile: `verification/${merchantId}/id-front-1.jpg`,
        idBackFile: `verification/${merchantId}/id-back-1.jpg`,
      },
    });
    expect(v.status).toBe("pending");
    expect(v.memberType).toBe("merchant");
    expect(v.userId).toBe(merchantId);
  });

  test("Verification 可建一条 creator 记录；一用户只能有一条核实", async () => {
    const v = await db.verification.create({
      data: {
        userId: creatorId,
        memberType: "creator",
        realName: `${TAG}学生`,
        phone: "13900000000",
        idCardNo: "320200200101011234",
        school: "江南大学",
        studentId: "2024000001",
        studentCardFile: `verification/${creatorId}/student-card-1.jpg`,
        idFrontFile: `verification/${creatorId}/id-front-1.jpg`,
      },
    });
    expect(v.status).toBe("pending");
    expect(v.memberType).toBe("creator");
    // userId @unique：同一用户第二条核实应失败
    await expect(
      db.verification.create({
        data: {
          userId: creatorId,
          memberType: "creator",
          realName: "重复",
          phone: "13900000001",
          idCardNo: "320200200101011235",
        },
      }),
    ).rejects.toThrow();
  });

  test("Recruit 可建一条 ownerId 为某用户的记录；平台招募 ownerId 可为空", async () => {
    const owned = await db.recruit.create({
      data: {
        title: `${TAG}-商家招募`,
        city: "无锡",
        place: "test",
        eventAt: new Date(),
        content: "",
        status: "open",
        isSample: false,
        ownerId: merchantId,
      },
    });
    expect(owned.ownerId).toBe(merchantId);
    const platform = await db.recruit.create({
      data: {
        title: `${TAG}-平台招募`,
        city: "无锡",
        place: "test",
        eventAt: new Date(),
        content: "",
        status: "open",
        isSample: false,
      },
    });
    expect(platform.ownerId).toBeNull();
    const withOwner = await db.recruit.findUnique({
      where: { id: owned.id },
      include: { owner: true },
    });
    expect(withOwner?.owner?.email).toContain(TAG);
  });

  test("User.memberType 可为 creator；老用户 memberType 为 null", async () => {
    const creator = await db.user.findUnique({ where: { id: creatorId } });
    expect(creator?.memberType).toBe("creator");
    const legacy = await db.user.create({
      data: { email: `${TAG}-legacy@test.local`, passwordHash: "!", role: "member" },
    });
    expect(legacy.memberType).toBeNull();
  });
});

// ---- Task 3: submitVerification / signup with member type ----
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { reviewVerification, submitVerification } from "../src/actions/verification";
import { signup } from "../src/actions/auth";

const TAG3 = `vfy3-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const TMP3 = mkdtempSync(path.join(os.tmpdir(), "aibvt-vfy3-"));
const PNG3 = pngBytes;

function png3(name = "doc.png") {
  return new File([PNG3], name, { type: "image/png" });
}
function pdf3(name = "doc.pdf") {
  return new File([new Uint8Array([1, 2])], name, { type: "application/pdf" });
}

let idCardSeq = 0;
const idCardRand = Math.random().toString(36).slice(2, 8);
// 实名防重（idCardHash 唯一）要求每个账号用唯一身份证号；旧测试多账号复用同一号已不合规。
function uniqIdCard(): string {
  idCardSeq += 1;
  return `ID${idCardRand}${String(idCardSeq).padStart(4, "0")}`;
}

const merchantFields = () => ({
  realName: `${TAG3}店主`,
  phone: "13800000000",
  idCardNo: uniqIdCard(),
  businessName: `${TAG3}小店`,
  businessLicenseNo: "91320200MA12345678",
});
const testPhone = () => "137" + randomInt(10_000_000, 99_999_999);
const merchantFiles = () => ({
  license: png3("license.png"),
  idFront: png3("front.png"),
  idBack: png3("back.png"),
});
const creatorFields = () => ({
  realName: `${TAG3}学生`,
  phone: "13900000000",
  idCardNo: uniqIdCard(),
  school: "江南大学",
  studentId: "2024000001",
});
const creatorFiles = () => ({ studentCard: png3("card.png"), idFront: png3("front.png") });

let mUserId = "";
let cUserId = "";
let reUserId = "";
let oUserId = "";
let r2UserId = "";

/** 递归列出目录下全部文件（空目录返回 []，不存在的目录返回 []）。 */
function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

async function cleanup3() {
  await db.verification
    .deleteMany({ where: { user: { email: { contains: TAG3 } } } })
    .catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG3 } } }).catch(() => undefined);
  rmSync(TMP3, { recursive: true, force: true });
}

describe("submitVerification / signup with member type", () => {
  beforeAll(async () => {
    process.env.UPLOAD_DIR = TMP3;
    const m = await db.user.create({
      data: { email: `${TAG3}-m@test.local`, passwordHash: "!", role: "member" },
    });
    mUserId = m.id;
    const c = await db.user.create({
      data: { email: `${TAG3}-c@test.local`, passwordHash: "!", role: "member" },
    });
    cUserId = c.id;
    const re = await db.user.create({
      data: { email: `${TAG3}-re@test.local`, passwordHash: "!", role: "member" },
    });
    reUserId = re.id;
    const o = await db.user.create({
      data: { email: `${TAG3}-o@test.local`, passwordHash: "!", role: "member" },
    });
    oUserId = o.id;
    const r2 = await db.user.create({
      data: { email: `${TAG3}-r2@test.local`, passwordHash: "!", role: "member" },
    });
    r2UserId = r2.id;
  });

  afterAll(async () => {
    await cleanup3();
    await db.$disconnect();
  });

  test("商家缺营业执照图应失败，不建 Verification", async () => {
    const { license: _l, ...noLicense } = merchantFiles();
    const r = await submitVerification(mUserId, "merchant", merchantFields(), noLicense);
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
    await expect(db.verification.findUnique({ where: { userId: mUserId } })).resolves.toBeNull();
  });

  test("达人缺学生证图应失败，不建 Verification", async () => {
    const { studentCard: _s, ...noCard } = creatorFiles();
    const r = await submitVerification(cUserId, "creator", creatorFields(), noCard);
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
    await expect(db.verification.findUnique({ where: { userId: cUserId } })).resolves.toBeNull();
  });

  test("商家营业执照传 PDF 应失败（Task 2 规则）", async () => {
    const r = await submitVerification(mUserId, "merchant", merchantFields(), {
      license: pdf3(),
      idFront: png3(),
      idBack: png3(),
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/图片|image/i);
  });

  test("完整商家资料只创建 pending 申请，审批前不授予企业身份", async () => {
    const r = await submitVerification(mUserId, "merchant", merchantFields(), merchantFiles());
    expect(r.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { userId: mUserId } });
    expect(v?.status).toBe("pending");
    expect(v?.memberType).toBe("merchant");
    expect(v?.businessName).toBe(merchantFields().businessName);
    expect(v?.licenseFile?.startsWith("verification/")).toBe(true);
    expect(v?.idFrontFile?.startsWith("verification/")).toBe(true);
    expect(v?.idBackFile?.startsWith("verification/")).toBe(true);
    const u = await db.user.findUnique({ where: { id: mUserId } });
    expect(u?.memberType).not.toBe("merchant");
  });

  test("同一用户重复提交更新同一条 Verification，不另建", async () => {
    const first = await submitVerification(reUserId, "merchant", merchantFields(), merchantFiles());
    expect(first.ok).toBe(true);
    const again = await submitVerification(
      reUserId,
      "merchant",
      { ...merchantFields(), realName: `${TAG3}店主二` },
      merchantFiles(),
    );
    expect(again.ok).toBe(true);
    const rows = await db.verification.findMany({ where: { userId: reUserId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].realName).toBe(`${TAG3}店主二`);
    expect(rows[0].revision).toBe(1);
    expect(rows[0].status).toBe("pending");
  });

  test("完整达人资料创建 Verification，memberType=creator", async () => {
    const r = await submitVerification(cUserId, "creator", creatorFields(), creatorFiles());
    expect(r.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { userId: cUserId } });
    expect(v?.status).toBe("pending");
    expect(v?.memberType).toBe("creator");
    expect(v?.school).toBe("江南大学");
    expect(v?.studentCardFile?.startsWith("verification/")).toBe(true);
    const u = await db.user.findUnique({ where: { id: cUserId } });
    expect(u?.memberType).not.toBe("creator");
  });

  test("signup 全套商家资料成功：建用户并建 pending 核实", async () => {
    const email = `${TAG3}-signup-m@test.local`;
    const r = await signup({
      email,
      password: "longenough1",
      nickname: "签约测试",
      memberType: "merchant",
      fields: { ...merchantFields(), phone: testPhone() },
      files: merchantFiles(),
    });
    expect(r.ok).toBe(true);
    const u = await db.user.findUnique({ where: { email } });
    expect(u?.memberType).toBe("student");
    const v = u ? await db.verification.findUnique({ where: { userId: u.id } }) : null;
    expect(v?.status).toBe("pending");
  });

  test("signup 缺营业执照图失败，且不留下用户（邮箱可重试）", async () => {
    const email = `${TAG3}-signup-fail@test.local`;
    const { license: _l, ...noLicense } = merchantFiles();
    const r = await signup({
      email,
      password: "longenough1",
      memberType: "merchant",
      fields: { ...merchantFields(), phone: testPhone() },
      files: noLicense,
    });
    expect(r).toMatchObject({ ok: false, error: "请上传营业执照图片" });
    await expect(db.user.findUnique({ where: { email } })).resolves.toBeNull();
  });

  test("signup 非法 memberType 失败", async () => {
    const r = await signup({
      email: `${TAG3}-signup-bad@test.local`,
      password: "longenough1",
      memberType: "admin" as unknown as "merchant",
      fields: merchantFields(),
      files: merchantFiles(),
    });
    expect(r.ok).toBe(false);
  });

  // ---- Fix round 1: Task 3 review 的两个 Important ----
  test('verification.ts 不含 "use server"：submitVerification 不再是暴露的 server action', () => {
    const src = readFileSync(path.resolve(__dirname, "../src/actions/verification.ts"), "utf-8");
    expect(src).not.toMatch(/^\s*"use server"/m);
  });

  test("中途文件失败不留孤儿文件：先存的营业执照图应被清理", async () => {
    const r = await submitVerification(oUserId, "merchant", merchantFields(), {
      license: png3("license.png"),
      idFront: pdf3("front.pdf"),
      idBack: png3("back.png"),
    });
    expect(r.ok).toBe(false);
    expect(walkFiles(path.join(TMP3, "verification", oUserId))).toHaveLength(0);
    await expect(db.verification.findUnique({ where: { userId: oUserId } })).resolves.toBeNull();
  });

  test("重复提交成功后，旧证件文件从磁盘删除，新文件存在", async () => {
    const first = await submitVerification(r2UserId, "merchant", merchantFields(), merchantFiles());
    expect(first.ok).toBe(true);
    const old = await db.verification.findUnique({ where: { userId: r2UserId } });
    const oldPaths = [old?.licenseFile, old?.idFrontFile, old?.idBackFile].filter(
      Boolean,
    ) as string[];
    expect(oldPaths).toHaveLength(3);
    for (const p of oldPaths) expect(existsSync(path.join(TMP3, p))).toBe(true);
    const again = await submitVerification(
      r2UserId,
      "merchant",
      { ...merchantFields(), realName: `${TAG3}店主三` },
      merchantFiles(),
    );
    expect(again.ok).toBe(true);
    for (const p of oldPaths) expect(existsSync(path.join(TMP3, p))).toBe(false);
    const now = await db.verification.findUnique({ where: { userId: r2UserId } });
    const newPaths = [now?.licenseFile, now?.idFrontFile, now?.idBackFile].filter(
      Boolean,
    ) as string[];
    expect(newPaths).toHaveLength(3);
    for (const p of newPaths) expect(existsSync(path.join(TMP3, p))).toBe(true);
  });

  test("商家改达人重复提交：旧营业执照与身份证反面图也被清理", async () => {
    const first = await submitVerification(oUserId, "merchant", merchantFields(), merchantFiles());
    expect(first.ok).toBe(true);
    const old = await db.verification.findUnique({ where: { userId: oUserId } });
    const oldPaths = [old?.licenseFile, old?.idFrontFile, old?.idBackFile].filter(
      Boolean,
    ) as string[];
    expect(oldPaths).toHaveLength(3);
    const again = await submitVerification(oUserId, "creator", creatorFields(), creatorFiles());
    expect(again.ok).toBe(true);
    for (const p of oldPaths) expect(existsSync(path.join(TMP3, p))).toBe(false);
    const now = await db.verification.findUnique({ where: { userId: oUserId } });
    expect(now?.memberType).toBe("creator");
    expect(now?.licenseFile).toBeNull();
    expect(now?.idBackFile).toBeNull();
    expect(now?.studentCardFile?.startsWith("verification/")).toBe(true);
    expect(existsSync(path.join(TMP3, now!.studentCardFile!))).toBe(true);
    expect(now?.idFrontFile).toBeNull();
  });
});

// ---- Task 4: reviewVerification / admin verification queue ----
const TAG4 = `vfy4-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const TMP4 = mkdtempSync(path.join(os.tmpdir(), "aibvt-vfy4-"));
let adminId = "";
let memberId = "";
let aUserId = "";
let rUserId = "";
let nUserId = "";
let xUserId = "";
let aVerifId = "";
let rVerifId = "";
let nVerifId = "";
let xVerifId = "";

async function cleanup4() {
  await db.verification
    .deleteMany({ where: { userId: { in: [aUserId, rUserId, nUserId, xUserId] } } })
    .catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAG4 } } }).catch(() => undefined);
  rmSync(TMP4, { recursive: true, force: true });
}

describe("reviewVerification / admin verification queue", () => {
  beforeAll(async () => {
    process.env.UPLOAD_DIR = TMP4;
    adminId = (
      await db.user.create({
        data: { email: `${TAG4}-admin@test.local`, passwordHash: "!", role: "admin" },
      })
    ).id;
    memberId = (
      await db.user.create({
        data: { email: `${TAG4}-member@test.local`, passwordHash: "!", role: "member" },
      })
    ).id;
    const mk = async (suffix: string) =>
      (
        await db.user.create({
          data: { email: `${TAG4}-${suffix}@test.local`, passwordHash: "!", role: "member" },
        })
      ).id;
    aUserId = await mk("a");
    rUserId = await mk("r");
    nUserId = await mk("n");
    xUserId = await mk("x");
    expect(
      (await submitVerification(aUserId, "merchant", merchantFields(), merchantFiles())).ok,
    ).toBe(true);
    expect(
      (await submitVerification(rUserId, "merchant", merchantFields(), merchantFiles())).ok,
    ).toBe(true);
    expect((await submitVerification(nUserId, "creator", creatorFields(), creatorFiles())).ok).toBe(
      true,
    );
    expect(
      (await submitVerification(xUserId, "merchant", merchantFields(), merchantFiles())).ok,
    ).toBe(true);
    aVerifId = (await db.verification.findUnique({ where: { userId: aUserId } }))!.id;
    rVerifId = (await db.verification.findUnique({ where: { userId: rUserId } }))!.id;
    nVerifId = (await db.verification.findUnique({ where: { userId: nUserId } }))!.id;
    xVerifId = (await db.verification.findUnique({ where: { userId: xUserId } }))!.id;
  }, 60000); // 4 次 submitVerification 走 SSH 隧道上的远端测试库，全量并行时默认 10s hook 超时会抖

  afterAll(async () => {
    await cleanup4();
    await db.$disconnect();
  });

  test("批准后 status=approved 且有 reviewedAt/reviewedBy", async () => {
    const res = await reviewVerification(aVerifId, "approved", undefined, adminId);
    expect(res.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { id: aVerifId } });
    expect(v?.status).toBe("approved");
    expect(v?.reviewedAt).not.toBeNull();
    expect(v?.reviewedBy).toBe(adminId);
    const u = await db.user.findUnique({ where: { id: aUserId } });
    expect(u?.memberType).toBe("merchant");
  });

  test("拒绝无 note 应失败，状态保持 pending", async () => {
    const res = await reviewVerification(rVerifId, "rejected", undefined, adminId);
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    const v = await db.verification.findUnique({ where: { id: rVerifId } });
    expect(v?.status).toBe("pending");
  });

  test("要求补资料无 note 应失败，状态保持 pending", async () => {
    const res = await reviewVerification(nVerifId, "needs_info", undefined, adminId);
    expect(res.ok).toBe(false);
    const v = await db.verification.findUnique({ where: { id: nVerifId } });
    expect(v?.status).toBe("pending");
  });

  test("拒绝带 note 成功，note 与 reviewedAt/reviewedBy 写入", async () => {
    const res = await reviewVerification(rVerifId, "rejected", "营业执照模糊", adminId);
    expect(res.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { id: rVerifId } });
    expect(v?.status).toBe("rejected");
    expect(v?.note).toBe("营业执照模糊");
    expect(v?.reviewedAt).not.toBeNull();
    expect(v?.reviewedBy).toBe(adminId);
  });

  test("要求补资料带 note 成功", async () => {
    const res = await reviewVerification(nVerifId, "needs_info", "请补身份证反面", adminId);
    expect(res.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { id: nVerifId } });
    expect(v?.status).toBe("needs_info");
    expect(v?.note).toBe("请补身份证反面");
    expect(v?.reviewedAt).not.toBeNull();
    expect(v?.reviewedBy).toBe(adminId);
  });

  test("非管理员调用应失败，状态保持 pending", async () => {
    const res = await reviewVerification(xVerifId, "approved", undefined, memberId);
    expect(res.ok).toBe(false);
    const noActor = await reviewVerification(xVerifId, "approved", undefined, undefined);
    expect(noActor.ok).toBe(false);
    const v = await db.verification.findUnique({ where: { id: xVerifId } });
    expect(v?.status).toBe("pending");
  });

  test("非法 decision 应失败", async () => {
    const res = await reviewVerification(xVerifId, "banana" as never, undefined, adminId);
    expect(res.ok).toBe(false);
    const v = await db.verification.findUnique({ where: { id: xVerifId } });
    expect(v?.status).toBe("pending");
  });

  test("不存在的核实 id 应失败", async () => {
    const res = await reviewVerification(
      "cm0000000000000000000000",
      "approved",
      undefined,
      adminId,
    );
    expect(res.ok).toBe(false);
  });

  test("已处理的核实不可重复审核", async () => {
    const first = await reviewVerification(xVerifId, "approved", undefined, adminId);
    expect(first.ok).toBe(true);
    const again = await reviewVerification(xVerifId, "approved", undefined, adminId);
    expect(again.ok).toBe(false);
    const v = await db.verification.findUnique({ where: { id: xVerifId } });
    expect(v?.status).toBe("approved");
  });
});

describe("Task 4 pages (source checks)", () => {
  const read = (p: string) => readFileSync(path.resolve(__dirname, `../${p}`), "utf-8");

  test("核实队列页存在：默认 pending、可按状态筛选、显示证件图、三操作", () => {
    const src = read("src/app/admin/verifications/page.tsx");
    expect(src).toContain("reviewVerification");
    expect(src).toContain("/api/admin/verification-file");
    expect(src).toContain("approved");
    expect(src).toContain("rejected");
    expect(src).toContain("needs_info");
    expect(src).toContain("memberType");
    expect(src).toContain("realName");
    expect(src).toContain("phone");
  });

  test("后台首页有“人工核实”入口与 pending 计数", () => {
    const src = read("src/app/admin/page.tsx");
    expect(src).toContain("/admin/verifications");
    expect(src).toContain("verification");
    expect(src).toMatch(/count\(\{\s*where:\s*\{\s*status:\s*"pending"/);
  });

  test("用户管理页显示 memberType 与核实状态", () => {
    const src = read("src/app/admin/users/page.tsx");
    expect(src).toContain("memberType");
    expect(src).toContain("verification");
  });
});

// ---- Fix wave 1: 重新提交核实（Finding 1）+ 注册回滚失败可区分错误（Finding 2）----
import { resubmitVerification } from "../src/actions/resubmit";

const TAGW = `vfyw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const TMPW = mkdtempSync(path.join(os.tmpdir(), "aibvt-vfyw-"));
let wAdminId = "";
let wRejUserId = "";
let wNeedUserId = "";
let wOtherUserId = "";

function resubmitFormData(memberType: "merchant" | "creator", realName: string): FormData {
  const fd = new FormData();
  fd.set("memberType", memberType);
  if (memberType === "merchant") {
    fd.set("realName", realName);
    fd.set("phone", "13800000000");
    fd.set("idCardNo", uniqIdCard());
    fd.set("businessName", `${TAGW}小店`);
    fd.set("businessLicenseNo", "91320200MA12345678");
    fd.set("license", png3("license.png"));
    fd.set("idFront", png3("front.png"));
    fd.set("idBack", png3("back.png"));
  } else {
    fd.set("realName", realName);
    fd.set("phone", "13900000000");
    fd.set("idCardNo", uniqIdCard());
    fd.set("school", "江南大学");
    fd.set("studentId", "2024000001");
    fd.set("studentCard", png3("card.png"));
    fd.set("idFront", png3("front.png"));
  }
  return fd;
}

async function cleanupW() {
  await db.verification
    .deleteMany({ where: { userId: { in: [wRejUserId, wNeedUserId, wOtherUserId] } } })
    .catch(() => undefined);
  // reviewVerification 给管理员写了 auditLog（userId=wAdminId），先删审计行，
  // 否则删用户时被外键挡住、整批 deleteMany 失败（错误又被 catch 吞掉，用户残留）。
  await db.auditLog.deleteMany({ where: { userId: wAdminId } }).catch(() => undefined);
  await db.user.deleteMany({ where: { email: { contains: TAGW } } }).catch(() => undefined);
  rmSync(TMPW, { recursive: true, force: true });
}

describe("Fix wave 1: resubmitVerification / 注册回滚失败", () => {
  beforeAll(async () => {
    process.env.UPLOAD_DIR = TMPW;
    wAdminId = (
      await db.user.create({
        data: { email: `${TAGW}-admin@test.local`, passwordHash: "!", role: "admin" },
      })
    ).id;
    const mk = async (suffix: string) =>
      (
        await db.user.create({
          data: { email: `${TAGW}-${suffix}@test.local`, passwordHash: "!", role: "member" },
        })
      ).id;
    wRejUserId = await mk("rej");
    wNeedUserId = await mk("need");
    wOtherUserId = await mk("other");
    // 被拒用户：商家提交 → 管理员拒绝带备注
    expect(
      (await submitVerification(wRejUserId, "merchant", merchantFields(), merchantFiles())).ok,
    ).toBe(true);
    const rejId = (await db.verification.findUnique({ where: { userId: wRejUserId } }))!.id;
    expect((await reviewVerification(rejId, "rejected", "营业执照模糊", wAdminId)).ok).toBe(true);
    // 待补资料用户：达人提交 → 管理员要求补资料带备注
    expect(
      (await submitVerification(wNeedUserId, "creator", creatorFields(), creatorFiles())).ok,
    ).toBe(true);
    const needId = (await db.verification.findUnique({ where: { userId: wNeedUserId } }))!.id;
    expect((await reviewVerification(needId, "needs_info", "请补身份证反面", wAdminId)).ok).toBe(
      true,
    );
    // 他人用户：商家提交 → 批准（重新提交时应保持不动）
    expect(
      (await submitVerification(wOtherUserId, "merchant", merchantFields(), merchantFiles())).ok,
    ).toBe(true);
    const otherId = (await db.verification.findUnique({ where: { userId: wOtherUserId } }))!.id;
    expect((await reviewVerification(otherId, "approved", undefined, wAdminId)).ok).toBe(true);
  }, 60000);

  afterAll(async () => {
    sessionHolder.session = null;
    await cleanupW();
    await db.$disconnect();
  });

  test("被拒用户重新提交完整商家资料 → 回到 pending，备注清掉，新证件存盘", async () => {
    sessionHolder.session = { user: { id: wRejUserId } };
    const old = await db.verification.findUnique({ where: { userId: wRejUserId } });
    expect(old?.status).toBe("rejected");
    expect(old?.note).toBe("营业执照模糊");
    const r = await resubmitVerification(resubmitFormData("merchant", `${TAGW}店主新`));
    expect(r.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { userId: wRejUserId } });
    expect(v?.status).toBe("pending");
    expect(v?.note).toBeNull();
    expect(v?.realName).toBe(`${TAGW}店主新`);
    expect(v?.licenseFile?.startsWith("verification/")).toBe(true);
    expect(existsSync(path.join(TMPW, v!.licenseFile!))).toBe(true);
    expect(existsSync(path.join(TMPW, v!.idFrontFile!))).toBe(true);
    expect(existsSync(path.join(TMPW, v!.idBackFile!))).toBe(true);
  });

  test("待补资料用户重新提交 → 回到 pending", async () => {
    sessionHolder.session = { user: { id: wNeedUserId } };
    const r = await resubmitVerification(resubmitFormData("creator", `${TAGW}学生新`));
    expect(r.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { userId: wNeedUserId } });
    expect(v?.status).toBe("pending");
    expect(v?.note).toBeNull();
    expect(v?.realName).toBe(`${TAGW}学生新`);
  });

  test("未登录不能重新提交", async () => {
    sessionHolder.session = null;
    const r = await resubmitVerification(resubmitFormData("merchant", `${TAGW}店主`));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/登录/);
  });

  test("会话用户只能提交自己的核实：他人已批准记录保持不动", async () => {
    sessionHolder.session = { user: { id: wNeedUserId } };
    const before = await db.verification.findUnique({ where: { userId: wOtherUserId } });
    expect(before?.status).toBe("approved");
    // 即便表单里塞了他人 userId（若实现误读它），也只能作用于会话用户
    const fd = resubmitFormData("creator", `${TAGW}学生又新`);
    fd.set("userId", wOtherUserId);
    const r = await resubmitVerification(fd);
    expect(r.ok).toBe(true);
    const after = await db.verification.findUnique({ where: { userId: wOtherUserId } });
    expect(after?.status).toBe("approved");
    expect(after?.realName).toBe(before?.realName);
    const mine = await db.verification.findUnique({ where: { userId: wNeedUserId } });
    expect(mine?.realName).toBe(`${TAGW}学生又新`);
  });

  test("verify-pending 页显示审核备注与重新提交入口", () => {
    const page = readFileSync(
      path.resolve(__dirname, "../src/app/auth/verify-pending/page.tsx"),
      "utf-8",
    );
    expect(page).toContain("note");
    expect(page).toContain("ResubmitForm");
    const form = readFileSync(
      path.resolve(__dirname, "../src/app/auth/verify-pending/resubmit-form.tsx"),
      "utf-8",
    );
    expect(form).toContain("resubmitVerification");
    expect(form).toContain("重新提交将使当前核实失效，需重新审核");
  });

  test("signup 核实失败且回滚删除失败时返回可区分错误", async () => {
    const email = `${TAGW}-rollback-fail@test.local`;
    const spy = vi.spyOn(db.user, "delete").mockRejectedValueOnce(new Error("db down"));
    try {
      const { license: _l, ...noLicense } = merchantFiles();
      const r = await signup({
        email,
        password: "longenough1",
        memberType: "merchant",
        fields: { ...merchantFields(), phone: testPhone() },
        files: noLicense,
      });
      expect(r.ok).toBe(false);
      expect(r.error).toBe("注册失败，请联系管理员处理");
      // 删除失败，用户行仍在（之后手动清理）
      await expect(db.user.findUnique({ where: { email } })).resolves.not.toBeNull();
    } finally {
      spy.mockRestore();
      await db.user.deleteMany({ where: { email } }).catch(() => undefined);
    }
  });
});
