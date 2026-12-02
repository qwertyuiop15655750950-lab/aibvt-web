import { rateLimit } from "@/lib/rate-limit";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { saveVerificationFile, VERIFICATION_FILE_FIELDS } from "@/lib/uploads";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (user && !rateLimit(`write:verification/files:${user.id}`, 20, 60_000)) {
    return jsonResponse(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const field = form?.get("field");
  if (
    !(file instanceof File) ||
    typeof field !== "string" ||
    !(VERIFICATION_FILE_FIELDS as readonly string[]).includes(field)
  ) {
    return jsonResponse(fail("证件文件或类型无效", ApiErrorCode.BAD_REQUEST), 400);
  }
  try {
    return jsonResponse(ok({ path: await saveVerificationFile(user.id, field, file) }));
  } catch {
    return jsonResponse(fail("证件上传失败，请检查格式和大小", ApiErrorCode.BAD_REQUEST), 400);
  }
}
