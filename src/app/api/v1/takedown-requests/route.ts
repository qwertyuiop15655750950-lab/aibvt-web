import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { requestTakedown } from "@/actions/takedown";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// 下架申请：免登录提交，单独限流（总纲 4.1）。
const schema = z
  .object({
    url: z.string().trim().url().max(500),
    reason: z.string().trim().min(5).max(500),
    contact: z.string().trim().min(3).max(100),
    consent: z.literal(true),
  })
  .strict();

function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

export async function POST(req: Request) {
  if (!rateLimit(`takedown:${clientIp(req)}`, 20, 60 * 60 * 1000)) {
    return jsonResponse(fail("提交过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return jsonResponse(
      fail("请填写有效的链接、申请理由与联系邮箱", ApiErrorCode.BAD_REQUEST),
      400,
    );
  }
  try {
    const res = await requestTakedown({
      targetType: "url",
      targetId: input.data.url,
      reason: input.data.reason,
      contact: input.data.contact,
    });
    if (!res.ok) return jsonResponse(fail(res.error ?? "提交失败", ApiErrorCode.BAD_REQUEST), 400);
    return jsonResponse(ok({ id: res.id }, "已提交，待处理"));
  } catch {
    return jsonResponse(fail("提交服务暂不可用，请稍后重试", ApiErrorCode.INTERNAL), 500);
  }
}
