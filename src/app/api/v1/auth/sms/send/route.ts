import { isIP } from "node:net";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { sendSmsCode } from "@/lib/sms";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const phone = String(body?.phone ?? "").trim();
  const purpose = String(body?.purpose ?? "login").trim() || "login";
  if (purpose !== "login") return jsonResponse(fail("验证码用途无效，请从对应页面获取"), 400);
  const proxyIp = (
    req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").at(-1)
  )?.trim();
  const ip = proxyIp && isIP(proxyIp) ? proxyIp : null;
  let r;
  try {
    r = await sendSmsCode(phone, ip, purpose);
  } catch {
    return jsonResponse(fail("短信服务不可用", ApiErrorCode.INTERNAL), 500);
  }
  if (!r.ok) {
    const status = r.status === 400 ? 400 : 429;
    return jsonResponse(
      fail(
        r.error ?? "发送失败",
        status === 429 ? ApiErrorCode.RATE_LIMITED : ApiErrorCode.BAD_REQUEST,
      ),
      status,
    );
  }
  return jsonResponse(ok({ testMode: r.testMode }, "发送成功"));
}
