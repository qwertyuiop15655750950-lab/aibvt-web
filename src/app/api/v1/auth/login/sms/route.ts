import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { verifySmsCode } from "@/lib/sms";
import { getJwtSecret, signJwt } from "@/lib/auth-context";
import { sessionUser, smsAccount } from "@/lib/account";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const phone = String(body?.phone ?? "").trim();
  const code = String(body?.code ?? "").trim();
  if (!/^1\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) return jsonResponse(fail("请输入有效手机号及六位验证码"), 400);
  const secret = getJwtSecret();
  if (!secret) return jsonResponse(fail("登录服务未配置", ApiErrorCode.INTERNAL), 503);
  const v = await verifySmsCode(phone, code);
  if (!v.ok) return jsonResponse(fail(v.error ?? "验证失败", ApiErrorCode.BAD_REQUEST), 400);
  const user = await smsAccount(phone);
  if (user.status !== "active") return jsonResponse(fail("账号已停用", ApiErrorCode.FORBIDDEN), 403);
  const token = signJwt({ sub: user.id, role: user.role, phone: user.phone ?? undefined }, secret);
  return jsonResponse(ok({ token, user: sessionUser(user) }));
}
