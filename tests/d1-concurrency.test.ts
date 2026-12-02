import { expect, test, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { encryptIdCard } from "../src/lib/crypto-id";
import { verifySmsCode } from "../src/lib/sms";
import { unlinkVerificationFile } from "../src/lib/uploads";
import { cleanupExpiredVerifications } from "../src/lib/verification-cleanup";

const consume = vi.hoisted(() =>
  vi.fn<(args: Prisma.SmsCodeUpdateManyArgs) => Promise<{ count: number }>>(),
);
const mask = vi.hoisted(() =>
  vi.fn<(args: Prisma.VerificationUpdateManyArgs) => Promise<{ count: number }>>(),
);
vi.mock("../src/lib/db", () => ({
  db: {
    smsCode: { findFirst: vi.fn(), updateMany: consume },
    verification: { findMany: vi.fn(), updateMany: mask },
  },
}));
vi.mock("../src/lib/uploads", () => ({ unlinkVerificationFile: vi.fn() }));

test("两个请求读到同一码，只有原子核销成功者可以登录", async () => {
  const row = { id: "sms", code: "123456", expiresAt: new Date(Date.now() + 60000) };
  vi.mocked(db.smsCode.findFirst).mockResolvedValue({
    ...row,
    used: false,
    phone: "13800000000",
    purpose: "login",
    attempts: 0,
    ip: null,
    createdAt: new Date(),
  });
  let used = false;
  consume.mockImplementation(async (args) => {
    expect(args.where).toMatchObject({ id: row.id, used: false });
    expect(args.data).toEqual({ used: true, attempts: { increment: 1 } });
    if (used) return { count: 0 };
    used = true;
    return { count: 1 };
  });
  const results = await Promise.all([
    verifySmsCode("13800000000", row.code),
    verifySmsCode("13800000000", row.code),
  ]);
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  expect(db.smsCode.updateMany).toHaveBeenCalledTimes(2);
});

test("删旧图期间重提，旧快照不能覆盖新密文和证件路径", async () => {
  const old = {
    id: "verification",
    revision: 0,
    idCardNo: encryptIdCard("123456789012345678"),
    idFrontFile: "old-front",
    idBackFile: null,
    studentCardFile: null,
    licenseFile: null,
  };
  const fresh = {
    ...old,
    revision: 1,
    idCardNo: encryptIdCard("123456789012345678"),
    idFrontFile: "new-front",
  };
  let current: Omit<typeof old, "idFrontFile"> & { idFrontFile: string | null } = old;
  const scan = vi.mocked(db.verification.findMany);
  scan.mockResolvedValue([
    {
      userId: "user",
      memberType: "creator",
      status: "approved",
      realName: "测试",
      phone: "13800000000",
      idCardHash: null,
      assignedAgentId: null,
      school: null,
      studentId: null,
      businessName: null,
      businessLicenseNo: null,
      note: null,
      reviewedAt: null,
      reviewedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...old,
    },
  ]);
  vi.mocked(unlinkVerificationFile).mockImplementation(async () => {
    current = fresh;
  });
  mask.mockImplementation(async ({ where, data }) => {
    if (where?.revision !== current.revision || where.idCardNo !== current.idCardNo)
      return { count: 0 };
    current = {
      ...current,
      idCardNo: String(data.idCardNo),
      idFrontFile: data.idFrontFile === null ? null : current.idFrontFile,
    };
    return { count: 1 };
  });
  expect(await cleanupExpiredVerifications()).toEqual({ scanned: 1, masked: 0, failed: 0 });
  expect(unlinkVerificationFile).toHaveBeenCalledExactlyOnceWith("old-front");
  expect(db.verification.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: old.id, revision: old.revision, idCardNo: old.idCardNo },
    }),
  );
  expect(current).toEqual(fresh);
});
