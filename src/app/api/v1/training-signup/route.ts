import { z } from "zod";
import { fail, jsonResponse, ok, ApiErrorCode } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
import { rateLimit } from "@/lib/rate-limit";
import { registerTraining, trainingSchema } from "@/lib/training-signup";

const schema = trainingSchema
  .extend({
    consent: z.literal(true),
    channel: z.enum(["public_class", "three_day"]).optional(),
    source: z.enum(["public_signup", "teacher_list"]).default("public_signup"),
  })
  .strict();

export async function POST(req: Request) {
  const result = schema.safeParse(await req.json().catch(() => null));
  if (!result.success) return jsonResponse(fail("请填写姓名、学校、手机号并同意提交"), 400);
  const { source, consent, channel, ...fields } = result.data;
  const user = await activeApiUser(req);
  if (source === "teacher_list" && (!user || !roleAllowed(user.role, "admin"))) {
    return jsonResponse(fail("老师名单由后台导入", ApiErrorCode.FORBIDDEN), 403);
  }
  const ip = req.headers.get("x-real-ip") ?? "unknown";
  if (!rateLimit("training:" + (user?.id ?? ip), 20, 60000))
    return jsonResponse(fail("操作过于频繁", ApiErrorCode.RATE_LIMITED), 429);
  await registerTraining(fields, source);
  return jsonResponse(ok({ received: true }, "报名已登记"));
}
