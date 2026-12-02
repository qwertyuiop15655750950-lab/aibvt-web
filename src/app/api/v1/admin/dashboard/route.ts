import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const actor = await activeApiUser(req);
    if (!actor) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
    if (!roleAllowed(actor.role, "admin"))
      return jsonResponse(fail("无权限", ApiErrorCode.FORBIDDEN), 403);
    const [pendingApplications, pendingVerifications, courses, draftCourses, jobs, recruits] =
      await Promise.all([
        db.application.count({ where: { status: "pending" } }),
        db.verification.count({ where: { status: "pending" } }),
        db.course.count({ where: { status: "published", isSample: false } }),
        db.course.count({ where: { status: "draft", isSample: false } }),
        db.job.count({ where: { status: "published", isSample: false } }),
        db.recruit.count({ where: { status: { in: ["open", "closing_soon"] }, isSample: false } }),
      ]);
    const response = jsonResponse(
      ok({ pendingApplications, pendingVerifications, courses, draftCourses, jobs, recruits }),
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return jsonResponse(fail("后台数据读取失败，请稍后重试", ApiErrorCode.INTERNAL), 503);
  }
}
