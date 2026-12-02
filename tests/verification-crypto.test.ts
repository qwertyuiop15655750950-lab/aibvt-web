import { pngBytes } from "./fixtures/png";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { reviewVerification, submitVerification } from "../src/actions/verification";
import { decryptIdCard, hashIdCard } from "../src/lib/crypto-id";

const TAG = `vfc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const TMP = mkdtempSync(path.join(os.tmpdir(), "aibvt-vfc-"));
const PNG = pngBytes;
const png = (n: string) => new File([PNG], n, { type: "image/png" });
const ID = `33010220${TAG.replace(/[^0-9]/g, "").slice(-8)}`.padEnd(18, "0").slice(0, 18);
const ID2 = `33010221${TAG.replace(/[^0-9]/g, "").slice(-8)}`.padEnd(18, "0").slice(0, 18);

const merchantFiles = () => ({
  license: png("l.png"),
  idFront: png("f.png"),
  idBack: png("b.png"),
});
const merchantFields = (idCardNo: string, name: string) => ({
  realName: `${TAG}${name}`,
  phone: "13800000000",
  idCardNo,
  businessName: `${TAG}${name}店`,
  businessLicenseNo: "91320200MA12345678",
});

describe("实名加密写入与防重", () => {
  let u1 = "";
  let u2 = "";
  let u3 = "";
  let admin = "";

  beforeAll(async () => {
    process.env.UPLOAD_DIR = TMP;
    u1 = (
      await db.user.create({
        data: { email: `${TAG}-1@test.local`, passwordHash: "!", role: "member" },
      })
    ).id;
    u2 = (
      await db.user.create({
        data: { email: `${TAG}-2@test.local`, passwordHash: "!", role: "member" },
      })
    ).id;
    u3 = (
      await db.user.create({
        data: { email: `${TAG}-3@test.local`, passwordHash: "!", role: "member" },
      })
    ).id;
    admin = (
      await db.user.create({
        data: { email: `${TAG}-admin@test.local`, passwordHash: "!", role: "admin" },
      })
    ).id;
  });

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { userId: admin } });
    await db.verification.deleteMany({ where: { userId: { in: [u1, u2, u3] } } });
    await db.user.deleteMany({ where: { email: { contains: TAG } } });
    rmSync(TMP, { recursive: true, force: true });
    await db.$disconnect();
  });

  test("写入即加密：idCardNo 存密文、idCardHash 存加盐哈希", async () => {
    const r = await submitVerification(u1, "merchant", merchantFields(ID, "甲"), merchantFiles());
    expect(r.ok).toBe(true);
    const v = await db.verification.findUnique({ where: { userId: u1 } });
    expect(v?.idCardNo).not.toContain(ID);
    expect(decryptIdCard(v!.idCardNo)).toBe(ID);
    expect(v?.idCardHash).toBe(hashIdCard(ID));
  });

  test("同一身份证号绑第二个账号被拒（非 rejected）", async () => {
    const r = await submitVerification(u2, "merchant", merchantFields(ID, "乙"), merchantFiles());
    expect(r.ok).toBe(false);
    expect(r.error).toContain("身份证");
  });

  test("被拒后同号可重新绑定到新账号", async () => {
    // u3 先用 ID2 提交并拒绝，之后另一个用户可复用 ID2
    const first = await submitVerification(
      u3,
      "merchant",
      merchantFields(ID2, "丙"),
      merchantFiles(),
    );
    expect(first.ok).toBe(true);
    const vid = (await db.verification.findUnique({ where: { userId: u3 } }))!.id;
    expect((await reviewVerification(vid, "rejected", "资料不全", admin)).ok).toBe(true);
    // u2 用已被拒的 ID2 提交应通过
    const rebind = await submitVerification(
      u2,
      "merchant",
      merchantFields(ID2, "丁"),
      merchantFiles(),
    );
    expect(rebind.ok).toBe(true);
  });
});
