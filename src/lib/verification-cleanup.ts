// 实名 7 天脱敏与删图（2026-11-18 接手，合规要求：idCardNo 明文/密文只在审核完结前保留）。
// 规则：status 为 approved/rejected、reviewedAt 距今超 7 天、且 idCardNo 尚未脱敏（不含 '*'）的记录，
// 先删除四类证件原图，再将身份证号覆写为掩码并清空路径；失败时保留路径供重试。
// 用相对导入，便于 scripts/cleanup-verifications.ts 直接经 tsx 运行（不依赖 tsconfig paths 别名）。
import { db } from "./db";
import { decryptIdCard, maskIdCard } from "./crypto-id";
import { unlinkVerificationFile } from "./uploads";

export type CleanupResult = { scanned: number; masked: number; failed: number };

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FILE_COLUMNS = ["idFrontFile", "idBackFile", "studentCardFile", "licenseFile"] as const;

export async function cleanupExpiredVerifications(now: Date = new Date()): Promise<CleanupResult> {
  const cutoff = new Date(now.getTime() - SEVEN_DAYS_MS);
  const rows = await db.verification.findMany({
    where: {
      status: { in: ["approved", "rejected"] },
      reviewedAt: { lte: cutoff },
      idCardNo: { not: { contains: "*" } },
    },
  });
  let masked = 0;
  let failed = 0;
  for (const v of rows) {
    try {
      const maskedNo = maskIdCard(decryptIdCard(v.idCardNo));
      const files = FILE_COLUMNS.map((c) => v[c]).filter((p): p is string => !!p);
      for (const file of files) await unlinkVerificationFile(file);
      const { count } = await db.verification.updateMany({
        where: { id: v.id, revision: v.revision, idCardNo: v.idCardNo },
        data: {
          idCardNo: maskedNo,
          idFrontFile: null,
          idBackFile: null,
          studentCardFile: null,
          licenseFile: null,
        },
      });
      masked += count;
    } catch {
      failed++;
    }
  }
  return { scanned: rows.length, masked, failed };
}
