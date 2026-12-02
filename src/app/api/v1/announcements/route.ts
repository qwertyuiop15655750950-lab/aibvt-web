import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const page = Math.min(Math.max(1, Math.trunc(Number(sp.get("page"))) || 1), 1_000_000);
  const pageSize = Math.min(Math.max(Math.trunc(Number(sp.get("pageSize"))) || 20, 1), 50);
  try {
    const where = { status: "published" as const };
    const [rows, total] = await Promise.all([
      db.announcement.findMany({
        where,
        orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { category: { select: { name: true } } },
      }),
      db.announcement.count({ where }),
    ]);
    return publicJson(
      ok({
        items: rows.map((a) => ({
          id: a.id,
          title: a.title,
          source: a.source,
          publishedAt: a.publishedAt,
          pinned: a.pinned,
          isSample: a.isSample,
          categoryName: a.category?.name ?? "公告",
        })),
        total,
        page,
        pageSize,
      }),
    );
  } catch {
    return jsonResponse(fail("公告加载失败，请重试", ApiErrorCode.INTERNAL), 503);
  }
}
