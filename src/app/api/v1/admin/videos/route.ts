import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { MAX_VIDEO_BYTES, saveVideo, removeVideo } from "@/lib/video-upload";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  let expectedOrigin = new URL(req.url).origin;
  const protocol = req.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const host = req.headers.get("host");
  // Nginx terminates HTTPS; its upstream URL is HTTP on loopback, not the browser origin.
  if (host && (protocol === "https" || protocol === "http")) {
    try {
      expectedOrigin = new URL(`${protocol}://${host}`).origin;
    } catch {
      return jsonResponse(fail("请求来源无效", ApiErrorCode.FORBIDDEN), 403);
    }
  }
  if (origin && origin !== expectedOrigin)
    return jsonResponse(fail("跨站请求被拒绝", ApiErrorCode.FORBIDDEN), 403);
  let user: Awaited<ReturnType<typeof activeApiUser>>;
  try {
    user = await activeApiUser(req);
  } catch {
    return jsonResponse(fail("登录状态验证暂时不可用，请稍后重试", ApiErrorCode.INTERNAL), 503);
  }
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  if (!roleAllowed(user.role, "admin"))
    return jsonResponse(fail("无权限", ApiErrorCode.FORBIDDEN), 403);
  const size = Number(req.headers.get("x-file-size"));
  const title = req.headers.get("x-video-title") || "";
  if (!req.body || !Number.isSafeInteger(size) || size <= 0 || size > MAX_VIDEO_BYTES)
    return jsonResponse(fail("视频不得超过2GB"), 400);
  let decoded: string;
  try {
    decoded = decodeURIComponent(title).trim();
  } catch {
    return jsonResponse(fail("标题格式无效"), 400);
  }
  if (!decoded || decoded.length > 120) return jsonResponse(fail("标题需为1至120字"), 400);
  try {
    const result = await saveVideo(req.body, size);
    try {
      await db.auditLog.create({
        data: {
          userId: user.id,
          action: "video.upload",
          targetType: "video",
          targetId: result.id,
          detail: JSON.stringify({ ...result, title: decoded }),
        },
      });
    } catch (error) {
      if (result.storage === "oss") await removeVideo(result.storageKey, "oss");
      else await removeVideo(result.storageKey);
      throw error;
    }
    return jsonResponse(ok(result), 201);
  } catch {
    return jsonResponse(
      fail("视频上传或记录保存失败，请检查格式、大小及服务器空间", ApiErrorCode.INTERNAL),
      500,
    );
  }
}
