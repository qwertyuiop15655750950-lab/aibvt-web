import { createHash, randomInt, randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { GET, POST } from "../src/app/api/v1/contracts/route";
import { GET as signatureGET } from "../src/app/api/v1/contracts/[id]/signature/route";
import {
  GET as adminGET,
  PATCH as adminPATCH,
} from "../src/app/api/v1/admin/creator-contracts/route";
import { POST as apply } from "../src/app/api/v1/applications/route";
import { GET as influencers } from "../src/app/api/v1/influencers/route";
import { POST as publicSms } from "../src/app/api/v1/auth/sms/send/route";
import { signJwt } from "../src/lib/auth-context";
import { encryptIdCard } from "../src/lib/crypto-id";
import { db } from "../src/lib/db";
import { contractSmsPurpose } from "../src/lib/creator-contracts";
import { reviewApplication } from "../src/lib/review";

vi.mock("../src/lib/auth", () => ({ auth: async () => null }));

const tag = "t2-" + randomUUID();
const secret = "t2-only";
const phone = "139" + randomInt(10_000_000, 99_999_999);
const idCard = "342200200001011234";
const Mask = "3422**********1234";
const profile = {
  city: tag,
  track: "meiye",
  tags: ["note"],
  contact: "13900000000",
  accountName: tag,
  accountUrl: "https://www.xiaohongshu.com/user/profile/test",
} as const;
let creator: string, admin: string, agent: string, recruit: string, dir: string;
let amateurId: string, legacyId: string;

beforeAll(async () => {
  vi.stubEnv("NEXTAUTH_SECRET", secret);
  dir = await mkdtemp(join(tmpdir(), "t2-signatures-"));
  vi.stubEnv("CONTRACT_UPLOAD_DIR", dir);
  creator = (
    await db.user.create({
      data: {
        email: `${tag}-creator@test.local`,
        memberType: "creator",
        verification: {
          create: {
            memberType: "creator",
            status: "pending",
            realName: "陈同学",
            phone,
            idCardNo: encryptIdCard(idCard),
          },
        },
      },
    })
  ).id;
  admin = (await db.user.create({ data: { email: `${tag}-admin@test.local`, role: "admin" } })).id;
  agent = (
    await db.user.create({ data: { email: `${tag}-agent@test.local`, role: "agent_admin" } })
  ).id;
  recruit = (
    await db.recruit.create({
      data: { title: tag, city: tag, place: tag, eventAt: new Date(), content: tag, needNote: 3 },
    })
  ).id;
  const demo = { platform: "douyin", track: "meiye", city: tag } as const;
  legacyId = (await db.influencer.create({ data: { ...demo, name: tag + "-legacy" } })).id;
  amateurId = (
    await db.influencer.create({ data: { ...demo, name: tag + "-amateur", amateur: true } })
  ).id;
});

afterAll(async () => {
  try {
    const users = [creator, admin, agent].filter(Boolean);
    await db.smsCode.deleteMany({ where: { phone } });
    await db.auditLog.deleteMany({ where: { userId: { in: users } } });
    await db.creatorContract.deleteMany({ where: { userId: creator } });
    await db.application.deleteMany({ where: { userId: creator } });
    await db.influencer.deleteMany({ where: { city: tag } });
    await db.recruit.deleteMany({ where: { title: tag } });
    await db.verification.deleteMany({ where: { userId: creator } });
    await db.user.deleteMany({ where: { id: { in: users } } });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
    await db.$disconnect();
  }
});

function req(path: string, user?: string, body?: unknown, method = body ? "POST" : "GET") {
  return new Request("http://localhost/api/v1/" + path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      "content-type": "application/json",
      "user-agent": "T2 regression",
      "x-real-ip": "192.0.2.10",
      ...(user ? { authorization: "Bearer " + signJwt({ sub: user, role: "admin" }, secret) } : {}),
    },
  });
}

test("管理员接口只接受数据库中的有效管理员身份", async () => {
  for (const user of [creator, agent, undefined]) {
    for (const path of ["admin/creator-contracts", "admin/creator-contracts?id=other"]) {
      expect((await adminGET(req(path, user))).status).toBe(403);
    }
    expect(
      (await adminPATCH(req("admin/creator-contracts", user, { id: "other" }, "PATCH"))).status,
    ).toBe(403);
  }
});

test("完整入驻：审核、脱敏、未签拦截、短信和 PNG 校验、落盘、签署激活、作废重签", async () => {
  const filed = await apply(req("applications", creator, profile));
  expect(filed.status).toBe(200);
  const applicationId = (await filed.json()).data.id;
  expect((await reviewApplication(db, applicationId, "approved", undefined, admin)).status).toBe(
    "needs_info",
  );
  expect(await db.creatorContract.count({ where: { userId: creator } })).toBe(0);
  await db.verification.update({ where: { userId: creator }, data: { status: "approved" } });
  expect((await reviewApplication(db, applicationId, "approved", undefined, admin)).status).toBe(
    "approved",
  );
  const pending = await db.creatorContract.findFirstOrThrow({ where: { userId: creator } });
  const id = pending.id;
  const url = "contracts?id=" + id;
  const signUrl = "contracts/" + id + "/signature";
  const adminUrl = "admin/creator-contracts?id=" + id;
  const options = { id, version: pending.templateVersion };
  const asImage = (user?: string) =>
    signatureGET(req(signUrl, user), { params: Promise.resolve({ id }) });
  const publicIds = async () =>
    (await (await influencers(req("influencers?city=" + tag))).json()).data.items.map(
      (it: { id: string }) => it.id,
    );
  const profileId = (await db.influencer.findUniqueOrThrow({ where: { userId: creator } })).id;
  const takeWork = () => apply(req("applications", creator, { ...profile, recruitId: recruit }));

  expect(pending).toMatchObject({
    status: "PENDING",
    realName: "陈同学",
    maskedIdCard: Mask,
    signatureUrl: null,
  });
  for (const term of [
    "一人一号真实创作",
    "官方报备",
    "不盗图",
    "不代写",
    "不虚假测评",
    "不刷量",
    "不买粉",
    "仅限平台站内",
    "平台办理",
    "95%",
    "5%",
  ]) {
    expect(pending.contentSnapshot).toContain(term);
  }
  expect(pending.contentSnapshot).not.toMatch(/培训机构|代理分润/);
  for (const res of [await GET(req(url, creator)), await adminGET(req(adminUrl, admin))]) {
    const raw = await res.text();
    expect(raw).toContain(Mask);
    expect(raw).not.toContain(idCard);
  }
  expect((await GET(req(url, agent))).status).toBe(404);
  expect(await publicIds()).toEqual([legacyId]);
  expect((await takeWork()).status).toBe(403);
  const queued = await db.application.create({
    data: {
      ...profile,
      tags: ["note"],
      userId: creator,
      recruitId: recruit,
      createdAt: new Date(Date.now() - 3_700_000),
    },
  });
  expect(
    (await reviewApplication(db, queued.id, "approved", undefined, admin, "note")).status,
  ).toBe("needs_info");
  expect((await db.recruit.findUniqueOrThrow({ where: { id: recruit } })).gotNote).toBe(0);

  expect(
    (await publicSms(req("auth/sms/send", undefined, { phone, purpose: contractSmsPurpose(id) })))
      .status,
  ).toBe(400);
  const send = await POST(req("contracts", creator, { ...options, action: "send_sms" }));
  expect(send.status).toBe(200);
  expect((await send.json()).data).toEqual({ testMode: true });
  const sms = await db.smsCode.findFirstOrThrow({
    where: { phone, purpose: contractSmsPurpose(id) },
  });
  const invalid = sms.code === "000000" ? "000001" : "000000";
  const raw = { width: 16, height: 16, channels: 4 } as const;
  const ink = Buffer.alloc(16 * 16 * 4);
  for (let i = 8; i < 32; i++) ink[i * 4 + 3] = 255;
  const png = await sharp(ink, { raw }).png().toBuffer();
  const blank = await sharp(Buffer.alloc(ink.length), { raw }).png().toBuffer();
  const valid = {
    ...options,
    action: "sign",
    agreed: true,
    code: sms.code,
    signature: png.toString("base64"),
  };
  const post = (payload: unknown, user = creator) => POST(req("contracts", user, payload));
  for (const bad of [
    { agreed: false },
    { signature: "" },
    { signature: "dGVzdA==" },
    { signature: blank.toString("base64") },
    { signature: png.subarray(0, -12).toString("base64") },
    { code: invalid },
  ])
    expect((await post({ ...valid, ...bad })).status).toBe(400);
  expect((await post({ ...valid, version: "wrong" })).status).toBe(409);
  expect((await post(valid, agent)).status).toBe(409);
  expect(await readdir(dir)).toEqual([]);
  expect(await db.smsCode.findUnique({ where: { id: sms.id } })).toMatchObject({
    used: false,
    attempts: 1,
  });

  const results = await Promise.all([post(valid), post(valid)]);
  expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  const hash = createHash("sha256").update(png).digest("hex");
  const stored = await db.creatorContract.findUniqueOrThrow({ where: { id } });
  expect(stored).toMatchObject({
    status: "SIGNED",
    fileHash: hash,
    clientMeta: { ip: "192.0.2.10", ua: "T2 regression" },
  });
  expect(stored.signedAt).toBeInstanceOf(Date);
  expect(stored.contentSnapshot).toBe(pending.contentSnapshot);
  expect(stored.signatureUrl).toMatch(/^\/uploads\/contracts\/[a-f0-9-]+\.png$/);
  expect(await readdir(dir)).toHaveLength(1);
  expect(await readFile(join(dir, stored.signatureUrl!.split("/").pop()!))).toEqual(png);
  expect(await db.smsCode.findUnique({ where: { id: sms.id } })).toMatchObject({ used: true });
  expect((await asImage()).status).toBe(401);
  expect((await asImage(agent)).status).toBe(404);
  for (const viewer of [admin, creator]) {
    const response = await asImage(viewer);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  }

  expect(await publicIds()).toEqual(expect.arrayContaining([legacyId, profileId]));
  expect(await publicIds()).not.toContain(amateurId);
  expect((await takeWork()).status).toBe(200);
  expect(
    (await reviewApplication(db, queued.id, "approved", undefined, admin, "note")).status,
  ).toBe("approved");

  const search = await adminGET(req("admin/creator-contracts?q=" + tag, admin));
  expect((await search.json()).data.items).toEqual([
    expect.objectContaining({ id, status: "SIGNED" }),
  ]);
  const revoke = await adminPATCH(req("admin/creator-contracts", admin, { id }, "PATCH"));
  expect(revoke.status).toBe(200);
  const nextId = (await revoke.json()).data.id;
  expect(nextId).not.toBe(id);
  expect(await db.creatorContract.findUnique({ where: { id } })).toMatchObject({
    status: "VOIDED",
    signatureUrl: stored.signatureUrl,
    fileHash: hash,
  });
  expect(await db.creatorContract.findUnique({ where: { id: nextId } })).toMatchObject({
    status: "PENDING",
    applicationId,
    signatureUrl: null,
  });
  expect((await asImage(admin)).status).toBe(200);
  expect((await adminPATCH(req("admin/creator-contracts", admin, { id }, "PATCH"))).status).toBe(
    409,
  );
  expect(await publicIds()).toEqual([legacyId]);
  expect((await takeWork()).status).toBe(403);

  await db.smsCode.update({
    where: { id: sms.id },
    data: { createdAt: new Date(Date.now() - 61_000) },
  });
  expect(
    (await post({ action: "send_sms", id: nextId, version: pending.templateVersion })).status,
  ).toBe(200);
  const nextSms = await db.smsCode.findFirstOrThrow({
    where: { phone, purpose: contractSmsPurpose(nextId) },
  });
  expect((await post({ ...valid, id: nextId, code: nextSms.code })).status).toBe(200);
  expect(await publicIds()).toContain(profileId);
});
