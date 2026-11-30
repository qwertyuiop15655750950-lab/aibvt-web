import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { saveAvatarFile } from "@/lib/avatar";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ctx = await activeApiUser(req);
  if (!ctx) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const fd = await req.formData().catch(() => null);
  const file = fd?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return jsonResponse(fail("请上传头像图片", ApiErrorCode.BAD_REQUEST), 400);
  }
  try {
    const url = await saveAvatarFile(ctx.id, file);
    await db.user.update({ where: { id: ctx.id }, data: { avatarUrl: url } });
    return jsonResponse(ok({ url }));
  } catch (e) {
    return jsonResponse(fail(e instanceof Error ? e.message : "上传失败", ApiErrorCode.BAD_REQUEST), 400);
  }
}
