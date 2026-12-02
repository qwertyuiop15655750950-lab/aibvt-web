import { pngBytes } from "./fixtures/png";
// Task 2 (member verification): verification file storage + protected admin route.
// - Filesystem tests use a temp UPLOAD_DIR, never the real <cwd>/uploads.
// - Route tests mock auth() (no real session); the role is re-checked against the
//   real dev DB, like requireRole does. Test users are tagged and cleaned up.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";

const sessionHolder = vi.hoisted(() => ({ session: null as { user?: { id?: string } } | null }));
vi.mock("@/lib/auth", () => ({ auth: async () => sessionHolder.session }));

const TMP = mkdtempSync(path.join(os.tmpdir(), "aibvt-uploads-"));
process.env.UPLOAD_DIR = TMP;

import {
  deleteVerificationFile,
  getUploadDir,
  readVerificationFile,
  saveVerificationFile,
} from "../src/lib/uploads";
import { GET } from "../src/app/api/admin/verification-file/route";
import { db } from "../src/lib/db";

const TAG = `upl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const PNG = pngBytes;
let adminId = "";
let memberId = "";
let suspendedAdminId = "";

async function cleanup() {
  await db.user.deleteMany({ where: { email: { contains: TAG } } }).catch(() => undefined);
  rmSync(TMP, { recursive: true, force: true });
}

beforeAll(async () => {
  const admin = await db.user.create({
    data: {
      email: `${TAG}-admin@test.local`,
      passwordHash: "!",
      nickname: "上传测试管理员",
      role: "admin",
    },
  });
  adminId = admin.id;
  const member = await db.user.create({
    data: {
      email: `${TAG}-member@test.local`,
      passwordHash: "!",
      nickname: "上传测试普通用户",
      role: "member",
    },
  });
  memberId = member.id;
  const suspended = await db.user.create({
    data: {
      email: `${TAG}-suspended@test.local`,
      passwordHash: "!",
      nickname: "上传测试停用管理员",
      role: "admin",
      status: "suspended",
    },
  });
  suspendedAdminId = suspended.id;
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

function pngFile(size = PNG.length, name = "id.png") {
  const bytes = new Uint8Array(size);
  bytes.set(PNG.subarray(0, Math.min(size, PNG.length)));
  return new File([bytes], name, { type: "image/png" });
}

describe("saveVerificationFile / readVerificationFile", () => {
  test("getUploadDir 优先使用 UPLOAD_DIR", () => {
    expect(getUploadDir()).toBe(TMP);
  });

  test("只接受图片类型，非图片应抛错", async () => {
    const f = new File([new Uint8Array([1, 2])], "x.pdf", { type: "application/pdf" });
    await expect(saveVerificationFile("u1", "license", f)).rejects.toThrow(/image/i);
  });

  test("单文件 >5MB 应抛错", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    await expect(saveVerificationFile("u1", "license", big)).rejects.toThrow(/5MB|too large|过大/i);
  });

  test("弱网上传的截断图片即使保留正确魔数也不可作为证件", async () => {
    await expect(saveVerificationFile("u1", "license", pngFile(8))).rejects.toThrow("不完整");
  });

  test("保存后按相对路径能读回同一字节，且路径不含原文件名", async () => {
    const rel = await saveVerificationFile("u1", "license", pngFile());
    expect(rel).toMatch(/^verification\/u1\/license-\d+.*\.png$/);
    expect(rel).not.toContain("id.png");
    const back = await readVerificationFile(rel);
    expect(back).not.toBeNull();
    expect(Buffer.from(back!).equals(Buffer.from(PNG))).toBe(true);
  });

  test("读不存在的文件返回 null", async () => {
    await expect(readVerificationFile("verification/u1/nope-1.png")).resolves.toBeNull();
  });

  test("路径穿越不读出根目录外的文件", async () => {
    await expect(readVerificationFile("verification/../../package.json")).resolves.toBeNull();
    await expect(readVerificationFile("../package.json")).resolves.toBeNull();
  });
});

describe("deleteVerificationFile", () => {
  test("删除已保存的文件，之后读不到", async () => {
    const rel = await saveVerificationFile("u1", "license", pngFile());
    expect(await deleteVerificationFile(rel)).toBe(true);
    await expect(readVerificationFile(rel)).resolves.toBeNull();
  });

  test("删除不存在的文件返回 false，不抛错", async () => {
    await expect(deleteVerificationFile("verification/u1/nope-1.png")).resolves.toBe(false);
  });

  test("穿越路径不删除根目录外的文件", async () => {
    const outside = path.join(os.tmpdir(), `aibvt-outside-${TAG}.txt`);
    writeFileSync(outside, "keep");
    try {
      await expect(deleteVerificationFile(`../${path.basename(outside)}`)).resolves.toBe(false);
      expect(existsSync(outside)).toBe(true);
    } finally {
      rmSync(outside, { force: true });
    }
  });
});

describe("GET /api/admin/verification-file", () => {
  test("未登录（无 session）返回 401", async () => {
    sessionHolder.session = null;
    const res = await GET(
      new NextRequest(
        "http://localhost/api/admin/verification-file?file=verification/u1/license-1.png",
      ),
    );
    expect(res.status).toBe(401);
  });

  test("普通会员返回 403", async () => {
    sessionHolder.session = { user: { id: memberId } };
    const res = await GET(
      new NextRequest(
        "http://localhost/api/admin/verification-file?file=verification/u1/license-1.png",
      ),
    );
    expect(res.status).toBe(403);
  });

  test("已停用管理员返回 403（角色每次查库，不只信 JWT）", async () => {
    sessionHolder.session = { user: { id: suspendedAdminId } };
    const res = await GET(
      new NextRequest(
        "http://localhost/api/admin/verification-file?file=verification/u1/license-1.png",
      ),
    );
    expect(res.status).toBe(403);
  });

  test("管理员可读到已保存的文件，字节一致", async () => {
    const rel = await saveVerificationFile("u1", "idFront", pngFile());
    sessionHolder.session = { user: { id: adminId } };
    const res = await GET(
      new NextRequest(
        `http://localhost/api/admin/verification-file?file=${encodeURIComponent(rel)}`,
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.equals(Buffer.from(PNG))).toBe(true);
  });

  test("管理员请求不存在的文件返回 404", async () => {
    sessionHolder.session = { user: { id: adminId } };
    const res = await GET(
      new NextRequest(
        "http://localhost/api/admin/verification-file?file=verification/u1/nope-1.png",
      ),
    );
    expect(res.status).toBe(404);
  });

  test("管理员请求穿越路径返回 404", async () => {
    sessionHolder.session = { user: { id: adminId } };
    const res = await GET(
      new NextRequest(
        "http://localhost/api/admin/verification-file?file=verification%2F..%2F..%2Fpackage.json",
      ),
    );
    expect(res.status).toBe(404);
  });
});
