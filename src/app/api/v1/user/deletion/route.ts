import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// 用户自助注销（《个人信息保护法》第 47 条：应提供删除/注销渠道）。
// 策略：立即停用账号（status=suspended，阻断一切登录）+ 匿名化账户级 PII（昵称/手机/邮箱/微信/头像/密码）。
// 实名核验与证件图片类数据不在此处级联删除，仍走既有 7 天脱敏销毁机制（见 lib/verification-cleanup.ts）。
export async function POST(req: Request) {
  const ctx = await activeApiUser(req);
  if (!ctx) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);

  const existing = await db.user.findUnique({ where: { id: ctx.id } });
  if (!existing) return jsonResponse(fail("账号不存在", ApiErrorCode.NOT_FOUND), 404);

  // 幂等：已停用/已注销直接返回成功，避免重复匿名化或审计刷屏。
  if (existing.status !== "active") {
    return jsonResponse(ok({ requested: true, alreadyProcessed: true }));
  }

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: ctx.id },
      data: {
        status: "suspended",
        nickname: null,
        email: null,
        phone: null,
        wechatOpenId: null,
        wechatUnionId: null,
        avatarUrl: null,
        passwordHash: null,
        city: null,
      },
    });
    await tx.auditLog.create({
      data: {
        userId: ctx.id,
        action: "user.deleted",
        targetType: "user",
        targetId: ctx.id,
        detail: "用户自助注销：账户级可识别信息已匿名化，账号已停用",
      },
    });
  });

  return jsonResponse(ok({ requested: true }));
}
