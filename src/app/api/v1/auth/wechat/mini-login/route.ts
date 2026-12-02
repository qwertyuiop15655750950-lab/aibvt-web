import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { getJwtSecret, signJwt } from "@/lib/auth-context";
import { exchangeLoginCode, exchangePhoneCode, getWechatAccessToken } from "@/lib/wechat";
import { mergeWechatAccount, sessionUser, WechatAccountConflict } from "@/lib/account";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const loginCode = String(body?.loginCode ?? "").trim();
  const phoneCode = String(body?.phoneCode ?? "").trim();
  if (!loginCode || !phoneCode) return jsonResponse(fail("请授权微信手机号，或使用短信登录"), 400);
  const secret = getJwtSecret();
  if (!secret) return jsonResponse(fail("登录服务未配置", ApiErrorCode.INTERNAL), 503);
  try {
    const session = await exchangeLoginCode(loginCode);
    const accessToken = await getWechatAccessToken();
    const phone = (await exchangePhoneCode(phoneCode, accessToken)).purePhoneNumber.trim();
    if (!/^1\d{10}$/.test(phone))
      return jsonResponse(fail("未获取到有效手机号，请使用短信登录"), 400);
    const user = await mergeWechatAccount({
      openid: session.openid,
      unionid: session.unionid,
      phone,
    });
    if (user.status !== "active")
      return jsonResponse(fail("账号已停用", ApiErrorCode.FORBIDDEN), 403);
    const token = signJwt(
      { sub: user.id, role: user.role, phone: user.phone ?? undefined },
      secret,
    );
    return jsonResponse(ok({ token, user: sessionUser(user) }));
  } catch (e) {
    return jsonResponse(
      fail(e instanceof WechatAccountConflict ? e.message : "微信登录失败，请重试或使用短信登录"),
      400,
    );
  }
}
