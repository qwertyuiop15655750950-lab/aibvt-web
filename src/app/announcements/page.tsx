import { publicContent, publicText } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { buildSearchQuery } from "@/lib/search";
import { formatDate } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";
import PageHero from "@/components/page-hero";

export const revalidate = 3600;

export async function generateMetadata() {
  return pageMeta({
    title: "公告中心",
    description: "红薯商书院公告中心：小红书官方新闻与政策转载、内部解读。",
    path: "/announcements",
  });
}

export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const q = typeof sp.q === "string" ? publicText(sp.q.trim()) : "";
  let items: {
    id: string;
    title: string;
    summary: string;
    source: string;
    publishedAt: Date;
    pinned: boolean;
    status: string;
    isSample: boolean;
    category: { name: string } | null;
  }[] = [];
  try {
    if (q) {
      const sq = buildSearchQuery(q);
      const rows = (await db.$queryRawUnsafe(sq.sql, ...sq.params)) as {
        id: string;
        title: string;
        summary: string;
      }[];
      const found = await db.announcement.findMany({
        where: { id: { in: rows.map((r) => r.id) }, status: "published" },
        include: { category: { select: { name: true } } },
      });
      const order = new Map(rows.map((r, i) => [r.id, i]));
      items = found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    } else {
      items = await db.announcement.findMany({
        where: { status: "published" },
        orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
        take: 20,
        skip: (page - 1) * 20,
        include: { category: { select: { name: true } } },
      });
    }
  } catch {
    items = [];
  }
  items = publicContent(items);
  return (
    <div className="wrap">
      <PageHero
        title="公告中心"
        subLines={[
          "小红书官方新闻、公告与政策统一收集整理。",
          "正式公告的标题与来源以官方原文为准。",
          "每天更新，重要变化第一时间同步。",
        ]}
        sticker={{ src: "/stickers/announcements.png" }}
      />
      <form
        method="get"
        style={{ display: "flex", gap: 10, alignItems: "flex-end", marginTop: 18 }}
      >
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <input name="q" defaultValue={q} placeholder="搜索公告关键词" />
        </div>
        <button type="submit" className="chip active">
          搜索
        </button>
      </form>
      <div className="notice-list" style={{ marginTop: 18 }}>
        {items.map((a) => {
          const catName = a.category?.name ?? "公告";
          const tagCls =
            catName === "新闻公告" ? " black" : catName.includes("书院") ? " gray" : "";
          const src =
            a.source && a.source !== "待发布" ? `来源：${a.source}` : formatDate(a.publishedAt);
          return (
            <Link key={a.id} className="notice" href={`/announcements/${a.id}`}>
              <span className={`tag${tagCls}`}>{catName}</span>
              <span className="n-title">
                {a.isSample ? "" : ""}
                {a.title}
              </span>
              <span className="n-src">{src}</span>
            </Link>
          );
        })}
        {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
      </div>
      <p className="count-line">每页 20 条 · 第 {page} 页</p>
    </div>
  );
}
