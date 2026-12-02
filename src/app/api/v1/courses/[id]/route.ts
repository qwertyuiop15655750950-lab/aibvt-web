import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { uploadedVideoId } from "@/lib/course-playback";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const course = await db.course.findFirst({
      where: { id, status: "published" },
      include: {
        category: { select: { name: true } },
        lessons: {
          orderBy: { order: "asc" },
          select: { id: true, order: true, title: true, content: true, videoUrl: true },
        },
      },
    });
    if (!course) return jsonResponse(fail("课程不存在或未发布", ApiErrorCode.NOT_FOUND), 404);
    return publicJson(
      ok({
        id: course.id,
        title: course.title,
        summary: course.summary,
        categoryName: course.category.name,
        difficulty: course.difficulty,
        teacher: course.teacher,
        coverUrl: course.coverUrl,
        durationMin: course.durationMin,
        sourceUrl: course.sourceUrl,
        lessons: course.lessons.map(({ videoUrl, ...lesson }) => {
          const hasPlayback = Boolean(uploadedVideoId(videoUrl));
          return { ...lesson, hasPlayback, videoUrl: hasPlayback ? null : videoUrl };
        }),
      }),
    );
  } catch {
    return jsonResponse(fail("课程暂时无法加载", ApiErrorCode.INTERNAL), 500);
  }
}
