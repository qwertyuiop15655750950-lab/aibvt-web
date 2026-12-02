import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { validApplicationContact, validApplicationUrl, validateApplication } from "@/lib/apply";
import { normalizeEmail } from "@/lib/auth-helpers";
import { SIGNED_CREATOR_REQUIRED } from "@/lib/creator-eligibility";
import { submitCreatorApplication } from "@/lib/submit-creator-application";

export const dynamic = "force-dynamic";
const schema = z
  .object({
    city: z.string().trim().min(1).max(100),
    track: z.enum(["meiye", "meizhuang", "lvyou", "shenghuo"]),
    tags: z
      .array(z.enum(["note", "camera", "live"]))
      .min(1)
      .max(3),
    contact: z.string().trim().max(200).refine(validApplicationContact),
    accountUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || validApplicationUrl(v))
      .optional(),
    accountName: z.string().trim().max(100).optional(),
    bio: z.string().max(2000).optional(),
    recruitId: z.string().trim().min(1).max(100).optional(),
  })
  .strict();
export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (user && !rateLimit(`write:applications:${user.id}`, 20, 60_000)) {
    return jsonResponse(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success || !validateApplication(input.data).ok)
    return jsonResponse(fail("报名资料格式错误", ApiErrorCode.BAD_REQUEST), 400);
  const data = input.data;
  if (data.recruitId && (!data.accountName || !data.accountUrl))
    return jsonResponse(fail("账号名称和作品链接必填"), 400);
  try {
    const result = await submitCreatorApplication({
      ...data,
      userId: user.id,
      email: user.email ? normalizeEmail(user.email) : null,
    });
    if (result.error === "closed") return jsonResponse(fail("招募不存在、已关闭或已招满"), 400);
    if (result.error === "rate")
      return jsonResponse(fail("提交过于频繁", ApiErrorCode.RATE_LIMITED), 429);
    if (result.error === "identity")
      return jsonResponse(fail(SIGNED_CREATOR_REQUIRED, ApiErrorCode.FORBIDDEN), 403);
    return jsonResponse(ok({ id: result.row.id, status: result.row.status }, "提交成功"));
  } catch {
    return jsonResponse(fail("提交服务暂不可用，请重试", ApiErrorCode.INTERNAL), 503);
  }
}
