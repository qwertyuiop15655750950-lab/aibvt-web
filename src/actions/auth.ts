"use server";
import { db } from "@/lib/db";
import { hashPassword, normalizeEmail, validateSignup } from "@/lib/auth-helpers";
import {
  submitVerification,
  type VerificationFields,
  type VerificationFiles,
} from "./verification";

export async function signup(input: {
  email: string;
  password: string;
  nickname?: string;
  memberType: "merchant" | "creator";
  fields: VerificationFields;
  files: VerificationFiles;
}) {
  const email = normalizeEmail(input.email);
  const v = validateSignup(email, input.password);
  if (!v.ok) return { ok: false, error: v.error };
  if (input.memberType !== "merchant" && input.memberType !== "creator") {
    return { ok: false, error: "请选择会员类型" };
  }
  const existing = await db.user.findUnique({ where: { email } }).catch(() => null);
  if (existing) return { ok: false, error: "该邮箱已注册" };
  // 手机号写进 User，网页与小程序才能落到同一个账号（两端互通）。
  const phone = input.fields.phone.trim();
  if (phone) {
    const byPhone = await db.user.findUnique({ where: { phone } }).catch(() => null);
    if (byPhone) return { ok: false, error: "该手机号已注册，可直接用手机验证码登录" };
  }
  const passwordHash = await hashPassword(input.password);
  const user = await db.user.create({
    data: {
      email,
      passwordHash,
      phone: phone || null,
      nickname: input.nickname ?? null,
      role: "member",
      memberType: "student",
    },
  });
  // 实名核实资料不合规时删掉刚建的账号，邮箱可重试（核实行尚未创建，无外键阻挡）。
  try {
    const r = await submitVerification(user.id, input.memberType, input.fields, input.files);
    if (!r.ok) throw new Error(r.error ?? "提交失败");
  } catch (e) {
    try {
      await db.user.delete({ where: { id: user.id } });
    } catch {
      // 回滚删除失败：用户行残留、无核实记录，且无后台删除入口，邮箱无法重注册。
      // 服务端记一条日志（只含内部 userId，无敏感信息），并返回可区分错误，
      // 让用户联系管理员处理，而不是拿着通用错误无限重试。
      console.error("[signup] rollback delete failed, orphan user left without verification", {
        userId: user.id,
      });
      return { ok: false, error: "注册失败，请联系管理员处理" };
    }
    return { ok: false, error: e instanceof Error ? e.message : "提交失败" };
  }
  // P1-9：注册后按同一邮箱自动关联此前游客提交的申请，兑现回执页“注册后可用同一邮箱查询申请进度”的承诺。
  await db.application.updateMany({ where: { email, userId: null }, data: { userId: user.id } });
  return { ok: true };
}
