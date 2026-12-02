import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await db.announcement.findFirst({
      where: { id, status: "published" },
      include: { category: { select: { name: true } } },
    });
    if (!row) return jsonResponse(fail("公告不存在或未发布", ApiErrorCode.NOT_FOUND), 404);
    return publicJson(
      ok({
        id: row.id,
        title: row.title,
        summary: row.summary,
        body: row.body,
        source: row.source,
        sourceUrl: row.sourceUrl,
        publishedAt: row.publishedAt,
        categoryName: row.category?.name ?? "公告",
        tags: row.tags,
        audience: row.audience,
      }),
    );
  } catch {
    return jsonResponse(fail("公告暂时无法加载", ApiErrorCode.INTERNAL), 500);
  }
}
