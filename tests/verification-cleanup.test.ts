import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { cleanupExpiredVerifications } from "../src/lib/verification-cleanup";
import { encryptIdCard, maskIdCard } from "../src/lib/crypto-id";

const TAG = `vcl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const TMP = mkdtempSync(path.join(os.tmpdir(), "aibvt-vcl-"));
const ID = "330102200001012345";

describe("实名 7 天脱敏与删图", () => {
  let userId = "";
  let fileRel = "";

  beforeAll(async () => {
    process.env.UPLOAD_DIR = TMP;
    userId = (await db.user.create({ data: { email: `${TAG}@test.local`, passwordHash: "!", role: "member" } })).id;
    const dir = path.join(TMP, "verification", userId);
    mkdirSync(dir, { recursive: true });
    fileRel = `verification/${userId}/id-front-1.jpg`;
    writeFileSync(path.join(TMP, fileRel), "fake-image-bytes");
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 3600 * 1000);
    await db.verification.create({
      data: {
        userId,
        memberType: "merchant",
        status: "approved",
        realName: `${TAG}店主`,
        phone: "13800000000",
        idCardNo: encryptIdCard(ID),
        idCardHash: null,
        businessName: `${TAG}店`,
        businessLicenseNo: "91320200MA12345678",
        idFrontFile: fileRel,
        reviewedAt: eightDaysAgo,
        reviewedBy: "admin",
      },
    });
  });

  afterAll(async () => {
    await db.verification.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { email: { contains: TAG } } });
    rmSync(TMP, { recursive: true, force: true });
    await db.$disconnect();
  });

  test("审核完结满 7 天 → 脱敏覆写 + 证件原图物理删除", async () => {
    expect(existsSync(path.join(TMP, fileRel))).toBe(true);
    const r = await cleanupExpiredVerifications();
    expect(r.masked).toBeGreaterThanOrEqual(1);
    const v = await db.verification.findUnique({ where: { userId } });
    expect(v?.idCardNo).toBe(maskIdCard(ID));
    expect(v?.idFrontFile).toBeNull();
    expect(existsSync(path.join(TMP, fileRel))).toBe(false);
  });

  test("已脱敏记录不再重复处理", async () => {
    await cleanupExpiredVerifications();
    const v = await db.verification.findUnique({ where: { userId } });
    expect(v?.idCardNo).toBe(maskIdCard(ID));
  });

  test("删图失败保留数据库路径，修复后重试", async () => {
    const dir = path.join(TMP, "cannot-unlink");
    mkdirSync(dir);
    await db.verification.update({ where: { userId }, data: {
      idCardNo: encryptIdCard(ID), licenseFile: "cannot-unlink",
    } });
    const failed = await cleanupExpiredVerifications();
    expect(failed.failed).toBeGreaterThanOrEqual(1);
    expect((await db.verification.findUniqueOrThrow({ where: { userId } })).licenseFile).toBe("cannot-unlink");
    rmSync(dir, { recursive: true });
    await cleanupExpiredVerifications();
    const row = await db.verification.findUniqueOrThrow({ where: { userId } });
    expect(row.licenseFile).toBeNull();
    expect(row.idCardNo).toBe(maskIdCard(ID));
  });
});
