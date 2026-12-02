import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";
import { redactIdCards } from "@/lib/crypto-id";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const [verification, applications, completedLessons] = await Promise.all([
    db.verification.findUnique({
      where: { userId: user.id },
      select: {
        status: true,
        memberType: true,
        school: true,
        businessName: true,
        realName: true,
        note: true,
      },
    }),
    db.application.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        city: true,
        track: true,
        tags: true,
        recruitId: true,
        status: true,
        reviewNote: true,
        createdAt: true,
      },
    }),
    db.lessonState.count({
      where: { userId: user.id, completed: true, lesson: { course: { status: "published" } } },
    }),
  ]);
  const { id, nickname, avatarUrl, phone, email, role, memberType, city } = user;
  return jsonResponse(
    ok({
      id,
      nickname: redactIdCards(nickname),
      avatarUrl,
      phone,
      email,
      role,
      memberType,
      city: redactIdCards(city),
      completedLessons,
      verification: verification && {
        ...verification,
        realName: redactIdCards(verification.realName),
        note: redactIdCards(verification.note),
        school: redactIdCards(verification.school),
        businessName: redactIdCards(verification.businessName),
      },
      applications: applications.map((row) => ({
        ...row,
        city: redactIdCards(row.city),
        reviewNote: redactIdCards(row.reviewNote),
      })),
    }),
  );
}
