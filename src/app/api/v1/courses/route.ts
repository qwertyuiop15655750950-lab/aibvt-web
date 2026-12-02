import type { Prisma } from "@prisma/client";
import { jsonResponse, ok, fail, ApiErrorCode, publicJson } from "@/lib/api-response";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const page = Math.min(Math.max(1, Math.trunc(Number(sp.get("page"))) || 1), 1_000_000);
  const pageSize = Math.min(Math.max(Math.trunc(Number(sp.get("pageSize"))) || 20, 1), 50);
  const categoryId = (sp.get("categoryId") ?? "").trim();
  const query = (sp.get("q") ?? "").trim().slice(0, 100);
  const difficulty = sp.get("difficulty");
  try {
    // 首页课程卡点进来时按分类过滤；无参数则返回全部已发布课程。
    const where: Prisma.CourseWhereInput = { status: "published" };
    if (categoryId) where.categoryId = categoryId;
    if (difficulty === "beginner" || difficulty === "intermediate" || difficulty === "advanced")
      where.difficulty = difficulty;
    if (query)
      where.OR = [
        ...(["title", "summary", "teacher"] as const).map((key) => ({
          [key]: { contains: query, mode: "insensitive" as const },
        })),
        { category: { name: { contains: query, mode: "insensitive" } } },
      ];
    const [rows, total, categories] = await Promise.all([
      db.course.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { category: { select: { name: true } } },
      }),
      db.course.count({ where }),
      db.category.findMany({
        where: { scope: "course" },
        orderBy: [{ sort: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
      }),
    ]);
    return publicJson(
      ok({
        items: rows.map((c) => ({
          id: c.id,
          title: c.title,
          summary: c.summary,
          difficulty: c.difficulty,
          teacher: c.teacher,
          coverUrl: c.coverUrl,
          categoryName: c.category?.name ?? "",
        })),
        total,
        page,
        pageSize,
        categories,
      }),
    );
  } catch {
    return jsonResponse(fail("后台课程连接失败，请稍后重试", ApiErrorCode.INTERNAL), 503);
  }
}
