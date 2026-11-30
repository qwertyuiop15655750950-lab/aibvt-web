import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";
import { redactIdCards } from "@/lib/crypto-id";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const ctx = await activeApiUser(req);
  if (!ctx) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const body = await req.json().catch(() => null);
  const nickname = typeof body?.nickname === "string" ? body.nickname.trim().slice(0, 30) : undefined;
  const avatarUrl = typeof body?.avatarUrl === "string" ? body.avatarUrl.trim().slice(0, 500) : undefined;
  if (nickname === undefined && avatarUrl === undefined) {
    return jsonResponse(fail("无可更新字段", ApiErrorCode.BAD_REQUEST), 400);
  }
  const data: { nickname?: string | null; avatarUrl?: string | null } = {};
  if (nickname !== undefined) data.nickname = nickname || null;
  if (avatarUrl !== undefined) data.avatarUrl = avatarUrl || null;
  const user = await db.user.update({ where: { id: ctx.id }, data });
  return jsonResponse(ok({ id: user.id, nickname: redactIdCards(user.nickname), avatarUrl: user.avatarUrl }));
}
