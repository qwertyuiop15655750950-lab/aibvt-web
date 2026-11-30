"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { submitCreatorApplication } from "@/lib/submit-creator-application";
import { validApplicationContact, validateApplication } from "@/lib/apply";
import { normalizeEmail } from "@/lib/auth-helpers";
import { parseCreatorTags } from "@/lib/influencer-tags";

export async function findApplicationsByEmail(email: string) {
  // P0-6：无鉴权枚举他人申请（PII）已堵死——仅登录本人查自己，或 admin/super_admin 查任意邮箱。
  // 角色与状态以后台库为准，不读 JWT。
  const sessionUser = await currentUser();
  const sessionId = (sessionUser as { id?: string } | null)?.id;
  if (!sessionId) throw new Error("请先登录再查询申请进度");
  const me = await db.user.findUnique({ where: { id: sessionId } });
  if (!me || me.status !== "active") throw new Error("请先登录再查询申请进度");
  const target = normalizeEmail(email);
  if (me.email !== target && me.role !== "admin" && me.role !== "super_admin") {
    throw new Error("只能查询自己的申请");
  }
  return db.application.findMany({ where: { email: target }, orderBy: { createdAt: "desc" } });
}

export async function submitApplication(formData: FormData) {
  const data = {
    city: String(formData.get("city") ?? ""),
    track: String(formData.get("track") ?? ""),
    contact: String(formData.get("contact") ?? ""),
    email: String(formData.get("email") ?? "") || undefined,
    accountUrl: String(formData.get("accountUrl") ?? "") || undefined,
    accountName: String(formData.get("accountName") ?? "") || undefined,
    bio: String(formData.get("bio") ?? "") || undefined,
    recruitId: String(formData.get("recruitId") ?? "") || undefined,
    tags: parseCreatorTags(formData.getAll("tags")),
  };
  // 邮箱先规范化再校验/限流/入库，与注册侧口径一致，防大小写变体绕过限流（2026-11-17 审查 Required）。
  if (data.email) data.email = normalizeEmail(data.email);
  const v = validateApplication(data);
  if (!v.ok) throw new Error(v.errors.join("；"));
  if (data.recruitId && !validApplicationContact(data.contact)) throw new Error("请填写有效的手机号、微信号或邮箱");
  const user = await currentUser().catch(() => null);
  const result = await submitCreatorApplication({ ...data, track: data.track as never, userId: (user as { id?: string } | null)?.id ?? null });
  if (result.error === "closed") throw new Error("招募不存在、已关闭或已招满");
  if (result.error === "rate") throw new Error("1 小时内最多提交 3 次，请稍后再试");
  if (result.error === "identity") redirect("/my-contracts");
  redirect("/apply?ok=1");
}
