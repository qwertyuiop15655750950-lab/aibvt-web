// Real-name verification submission (Task 3) and admin review (Task 4).
// Merchant and creator members submit real-name materials at signup;
// an admin reviews them later (Task 4). Nothing here auto-approves:
// a Verification is always created with status "pending".
// Documents are stored via Task 2 saveVerificationFile (images only,
// <=5MB, under <cwd>/uploads, never the original filename, never logged).
// NOTE: this module is deliberately NOT "use server" — submitVerification
// is an internal server-side function called only by signup
// (src/actions/auth.ts), and reviewVerification is a plain function taking
// the actor's id (same split as lib/reviewApplication: the testable core
// takes actorId, the thin server-action wrapper does requireRole).
// Neither must ever be directly callable by a client: submitVerification
// takes a raw userId and can reset an approved record to pending;
// reviewVerification takes a raw actorId and writes review outcomes.
import { db } from "@/lib/db";
import { roleAllowed } from "@/lib/auth-helpers";
import { verificationScope } from "@/lib/workbench-access";
import { deleteVerificationFile, saveVerificationFile } from "@/lib/uploads";
import { encryptIdCard, hashIdCard } from "@/lib/crypto-id";

export type MemberTypeInput = "merchant" | "creator" | "agent";

export interface VerificationFields {
  realName: string;
  phone: string;
  idCardNo: string;
  businessName?: string;
  businessLicenseNo?: string;
  school?: string;
  studentId?: string;
}

export interface VerificationFiles {
  license?: File | null;
  studentCard?: File | null;
  idFront?: File | null;
  idBack?: File | null;
}

const TEXT_LABELS: Record<string, string> = {
  realName: "真实姓名",
  phone: "手机号",
  idCardNo: "身份证号",
  businessName: "门店/企业名称",
  businessLicenseNo: "营业执照号",
  school: "学校",
  studentId: "学号",
};

const FILE_LABELS: Record<string, string> = {
  license: "营业执照图片",
  studentCard: "学生证图片",
  idFront: "身份证正面图",
  idBack: "身份证反面图",
};

const REQUIRED_TEXT: Record<MemberTypeInput, (keyof VerificationFields)[]> = {
  merchant: ["realName", "phone", "idCardNo", "businessName", "businessLicenseNo"],
  agent: ["realName", "phone", "idCardNo", "businessName", "businessLicenseNo"],
  // 学号改为选填：学生证照片已能证明在校身份，减少注册摩擦（2026-11-19）。
  creator: ["realName", "phone", "idCardNo", "school"],
};

const REQUIRED_FILES: Record<MemberTypeInput, (keyof VerificationFiles)[]> = {
  merchant: ["license", "idFront", "idBack"],
  agent: ["license", "idFront", "idBack"],
  // 身份证正面图改为选填：审核需要时再让用户补（needs_info）。
  creator: ["studentCard"],
};

const FILE_COLUMN: Record<
  keyof VerificationFiles,
  "licenseFile" | "studentCardFile" | "idFrontFile" | "idBackFile"
> = {
  license: "licenseFile",
  studentCard: "studentCardFile",
  idFront: "idFrontFile",
  idBack: "idBackFile",
};

function isUpload(v: unknown): v is File {
  return typeof File !== "undefined" && v instanceof File && v.size > 0;
}

/** Best-effort delete of stored files; never throws, so cleanup never masks the original error. */
async function cleanupFiles(paths: (string | undefined | null)[]) {
  await Promise.all(paths.filter((p): p is string => !!p).map((p) => deleteVerificationFile(p)));
}

/**
 * Submit (or resubmit) real-name verification materials for a user.
 * Creates one Verification with status "pending"; a resubmission updates
 * the same row (userId is @unique) and resets it to pending, clearing
 * any earlier review outcome. User.memberType changes only after approval.
 * Returns { ok: false, error } when any required field/file is missing
 * or a file is rejected by Task 2 rules; never creates an approved identity.
 * Files saved in a failed call are deleted again; on a successful
 * resubmission the old files that were replaced (including files dropped
 * by a member-type switch) are deleted, so no unreferenced ID document
 * is left on disk.
 */
export async function submitVerification(
  userId: string,
  memberType: MemberTypeInput,
  fields: VerificationFields,
  files: VerificationFiles,
): Promise<{ ok: boolean; error?: string }> {
  if (memberType !== "merchant" && memberType !== "creator" && memberType !== "agent") {
    return { ok: false, error: "请选择会员类型" };
  }
  const user = await db.user.findUnique({ where: { id: userId } }).catch(() => null);
  if (!user) return { ok: false, error: "用户不存在" };
  for (const key of REQUIRED_TEXT[memberType]) {
    if (!fields[key]?.trim()) return { ok: false, error: `请填写${TEXT_LABELS[key]}` };
  }
  for (const key of REQUIRED_FILES[memberType]) {
    if (!isUpload(files[key])) return { ok: false, error: `请上传${FILE_LABELS[key]}` };
  }
  // Fetch the pre-existing row first: on a successful resubmission its
  // replaced files must be deleted (a failed call must NOT touch them —
  // the row is still live until the transaction below succeeds).
  const existing = await db.verification.findUnique({ where: { userId } }).catch(() => null);
  // 实名防重（2026-11-18 接手）：同一身份证号已绑定其他账号、且该记录非 rejected 时拒绝。
  // idCardHash 走唯一索引，凭哈希判断，不比对明文。
  const idCardHash = hashIdCard(fields.idCardNo.trim());
  const idCardConflict = await db.verification
    .findUnique({ where: { idCardHash } })
    .catch(() => null);
  if (idCardConflict && idCardConflict.userId !== userId && idCardConflict.status !== "rejected") {
    return { ok: false, error: "该身份证号已用于其他账号的实名认证" };
  }
  const saved: Partial<
    Record<"licenseFile" | "studentCardFile" | "idFrontFile" | "idBackFile", string>
  > = {};
  try {
    for (const key of REQUIRED_FILES[memberType]) {
      saved[FILE_COLUMN[key]] = await saveVerificationFile(userId, key, files[key] as File);
    }
  } catch (e) {
    await cleanupFiles(Object.values(saved));
    return { ok: false, error: e instanceof Error ? e.message : "证件上传失败" };
  }
  const data = {
    memberType,
    status: "pending" as const,
    realName: fields.realName.trim(),
    phone: fields.phone.trim(),
    // 合规：idCardNo 永不存明文——存 AES-256-GCM 密文，idCardHash 存加盐哈希（防重）。
    idCardNo: encryptIdCard(fields.idCardNo.trim()),
    idCardHash,
    businessName: memberType !== "creator" ? fields.businessName!.trim() : null,
    businessLicenseNo: memberType !== "creator" ? fields.businessLicenseNo!.trim() : null,
    school: memberType === "creator" ? fields.school!.trim() : null,
    studentId: memberType === "creator" ? (fields.studentId ?? "").trim() || null : null,
    licenseFile: saved.licenseFile ?? null,
    studentCardFile: saved.studentCardFile ?? null,
    idFrontFile: saved.idFrontFile ?? null,
    idBackFile: saved.idBackFile ?? null,
    note: null,
    reviewedAt: null,
    reviewedBy: null,
  };
  try {
    await db.verification.upsert({
      where: { userId },
      update: { ...data, assignedAgentId: null, revision: { increment: 1 } },
      create: { userId, ...data },
    });
  } catch {
    await cleanupFiles(Object.values(saved));
    return { ok: false, error: "提交失败，请重试" };
  }
  // Resubmission succeeded: delete old files that the new submission
  // replaced (including files dropped by a member-type switch, whose
  // columns are now null). New paths are never in this list — filenames
  // are unique per save — but the Set guard makes that explicit.
  if (existing) {
    const newPaths = new Set(Object.values(saved));
    await cleanupFiles(
      [
        existing.licenseFile,
        existing.studentCardFile,
        existing.idFrontFile,
        existing.idBackFile,
      ].filter((p): p is string => !!p && !newPaths.has(p)),
    );
  }
  return { ok: true };
}

export type ReviewDecision = "approved" | "rejected" | "needs_info";

const REVIEW_DECISIONS: ReviewDecision[] = ["approved", "rejected", "needs_info"];

/**
 * Admin review of a submitted Verification (Task 4).
 * Only a "pending" record can be reviewed; rejected / needs_info require
 * a note; every decision writes reviewedAt/reviewedBy plus a
 * verification.review audit log. The database gate also covers direct
 * calls: only platform admins and the assigned, approved agent qualify.
 */
export async function reviewVerification(
  id: string,
  decision: ReviewDecision,
  note?: string,
  actorId?: string,
): Promise<{ ok: boolean; error?: string; forbidden?: boolean }> {
  if (!REVIEW_DECISIONS.includes(decision)) return { ok: false, error: "非法审核决定" };
  if (!actorId) return { ok: false, error: "无权限", forbidden: true };
  const actor = await db.user.findUnique({ where: { id: actorId } }).catch(() => null);
  if (
    !actor ||
    actor.status !== "active" ||
    !(roleAllowed(actor.role, "admin") || actor.role === "agent_admin")
  ) {
    return { ok: false, error: "无权限", forbidden: true };
  }
  const scope = verificationScope(actor);
  const v = await db.verification.findFirst({ where: { id, ...scope } });
  if (!v)
    return { ok: false, error: "无权限或核实记录不存在", forbidden: actor.role === "agent_admin" };
  const trimmedNote = note?.trim() || "";
  if (decision === "rejected" && !trimmedNote) return { ok: false, error: "拒绝须填写原因" };
  if (decision === "needs_info" && !trimmedNote)
    return { ok: false, error: "要求补资料须填写说明" };
  if (v.status !== "pending")
    return { ok: false, error: `该核实已处理（${v.status}），不可重复审核` };
  // 原子守卫（2026-11-17 审查建议）：更新带 status=pending 条件，并发/重复审核时
  // 后到者影响 0 行即整事务回滚，不双重生效。
  let conflict = false;
  try {
    await db.$transaction(async (tx) => {
      const r = await tx.verification.updateMany({
        where: { id, status: "pending", revision: v.revision, ...scope },
        data: {
          status: decision,
          note: trimmedNote || null,
          reviewedAt: new Date(),
          reviewedBy: actorId,
          // 拒绝即释放该身份证号的实名占用（清掉唯一哈希），他人可重新绑定（合规：仅 rejected 可复用）。
          ...(decision === "rejected" ? { idCardHash: null } : {}),
        },
      });
      if (r.count !== 1) {
        conflict = true;
        throw new Error("该核实已处理，不可重复审核");
      }
      if (decision === "approved") {
        const target = await tx.user.findUnique({
          where: { id: v.userId },
          select: { role: true },
        });
        if (!target) throw new Error("用户不存在");
        const role =
          v.memberType === "agent"
            ? target.role === "member"
              ? "agent_admin"
              : target.role
            : target.role === "agent_admin"
              ? "member"
              : target.role;
        await tx.user.update({ where: { id: v.userId }, data: { memberType: v.memberType, role } });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: "verification.review",
          targetType: "verification",
          targetId: id,
          detail: decision,
        },
      });
    });
  } catch {
    if (
      conflict &&
      actor.role === "agent_admin" &&
      !(await db.verification.findFirst({ where: { id, ...scope }, select: { id: true } }))
    ) {
      return { ok: false, error: "无权限", forbidden: true };
    }
    return { ok: false, error: conflict ? "该核实已处理，不可重复审核" : "审核失败，请重试" };
  }
  return { ok: true };
}
