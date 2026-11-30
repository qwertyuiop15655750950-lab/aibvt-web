"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";

// 下架申请：不登录可提交；不公开提交人信息。
// AuditLog.userId 为外键，访客提交时用占位用户 guest-takedown@aibvt.internal 记账（仅后台可见）。
export async function requestTakedown(input: { targetType: string; targetId: string; reason: string; contact?: string }) {
  if (!input.targetType || !input.targetId || !input.reason?.trim()) {
    return { ok: false, error: "请填写下架对象与原因" };
  }
  // 长度上限：免登录入口，防灌超长文本刷爆 AuditLog（2026-11-17 代码审查 Required）。
  if (
    input.targetType.length > 30 ||
    input.targetId.length > 100 ||
    input.reason.trim().length > 500 ||
    (input.contact ?? "").length > 100
  ) {
    return { ok: false, error: "填写内容过长，请精简后重试" };
  }
  const guest = await db.user.upsert({
    where: { email: "guest-takedown@aibvt.internal" },
    update: {},
    create: { email: "guest-takedown@aibvt.internal", passwordHash: "!", nickname: "访客下架申请", role: "member" },
  });
  const log = await db.auditLog.create({
    data: {
      userId: guest.id,
      action: "takedown.request",
      targetType: input.targetType,
      targetId: input.targetId,
      detail: `原因：${input.reason}${input.contact ? `；联系方式：${input.contact}` : ""}`,
    },
  });
  return { ok: true, id: log.id };
}

// 表单版下架申请（供 /apply/takedown 调用）：提交后进后台“下架申请待办”。
export async function submitTakedown(formData: FormData) {
  const res = await requestTakedown({
    targetType: String(formData.get("targetType") ?? ""),
    targetId: String(formData.get("targetId") ?? ""),
    reason: String(formData.get("reason") ?? ""),
    contact: String(formData.get("contact") ?? "") || undefined,
  });
  if (!res.ok) throw new Error(res.error ?? "提交失败");
  redirect("/apply/takedown?takedown=1");
}
