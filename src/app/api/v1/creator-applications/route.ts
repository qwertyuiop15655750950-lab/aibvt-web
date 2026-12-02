import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { submitCreatorApplication } from "@/lib/submit-creator-application";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// 游客申请成为达人（总纲 4.1）：游客可投，少邮箱 1 小时 ≤3 次；此处按手机号再兜一层。
const trackMap: Record<string, "meiye" | "meizhuang" | "lvyou" | "shenghuo"> = {
  美业: "meiye",
  美妆: "meizhuang",
  旅游: "lvyou",
  生活: "shenghuo",
};

const schema = z
  .object({
    name: z.string().trim().min(1).max(50),
    school: z.string().trim().min(1).max(100),
    city: z.string().trim().min(1).max(100),
    track: z.enum(["美业", "美妆", "旅游", "生活"]),
    accountName: z.string().trim().min(1).max(100),
    accountUrl: z.string().trim().url().max(500),
    phone: z.string().regex(/^1\d{10}$/),
    email: z.string().trim().email().max(200).optional().or(z.literal("")),
    consent: z.literal(true),
  })
  .strict();

export async function POST(req: Request) {
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return jsonResponse(fail("请完整填写有效资料并确认在校身份", ApiErrorCode.BAD_REQUEST), 400);
  }
  const d = input.data;
  if (!rateLimit(`creator-apply:${d.phone}`, 3, 60 * 60 * 1000)) {
    return jsonResponse(fail("1 小时内最多提交 3 次，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  const email = d.email ? d.email.trim().toLowerCase() : null;
  try {
    const result = await submitCreatorApplication({
      userId: null,
      city: d.city,
      track: trackMap[d.track],
      contact: d.phone,
      email,
      accountName: d.accountName,
      accountUrl: d.accountUrl,
      bio: `姓名：${d.name}；学校：${d.school}`,
      tags: [],
    });
    if (result.error === "rate")
      return jsonResponse(fail("提交过于频繁", ApiErrorCode.RATE_LIMITED), 429);
    if (result.error === "closed")
      return jsonResponse(fail("招募不存在、已关闭或已招满", ApiErrorCode.BAD_REQUEST), 400);
    if (result.error === "identity")
      return jsonResponse(fail("请先完成实名认证", ApiErrorCode.FORBIDDEN), 403);
    return jsonResponse(ok({ id: result.row.id }, "已提交，待审核"));
  } catch {
    return jsonResponse(fail("提交服务暂不可用，请稍后重试", ApiErrorCode.INTERNAL), 500);
  }
}
