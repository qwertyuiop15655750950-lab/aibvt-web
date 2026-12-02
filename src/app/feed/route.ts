import { publicContent } from "@/lib/content-guard";
import { db } from "@/lib/db";
import { SITE_URL, SITE_NAME } from "@/lib/seo";

// 保持 force-dynamic：本地构建机连不上生产库，改 ISR 会在构建期预渲染 /feed——
// 查询失败即构建失败、连上空库则把空 feed 烘焙进初始缓存（2026-11-17 审查第 2 轮实测）。
export const dynamic = "force-dynamic";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function GET() {
  let items: {
    id: string;
    title: string;
    summary: string;
    publishedAt: Date;
    isSample: boolean;
  }[] = [];
  try {
    items = await db.announcement.findMany({
      where: { status: "published" },
      orderBy: { publishedAt: "desc" },
      take: 20,
    });
  } catch (e) {
    // 不吞错返回空 feed：DB 故障应是真 500，而不是一份看似正常的空 RSS（2026-11-17 审查 Optional）。
    console.error("[feed] announcement query failed", e);
    throw e;
  }
  const rss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(SITE_NAME)}</title><link>${SITE_URL}</link><description>红薯商书院公告</description>${publicContent(
    items,
  )
    .map(
      (a) =>
        `<item><title>${esc((a.isSample ? "【示例】" : "") + a.title)}</title><link>${SITE_URL}/announcements/${a.id}</link><description>${esc(a.summary)}</description><pubDate>${a.publishedAt.toUTCString()}</pubDate></item>`,
    )
    .join("")}</channel></rss>`;
  return new Response(rss, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
