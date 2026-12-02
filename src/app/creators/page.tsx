import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { PLATFORM_LABEL, TRACK_LABEL } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";
import PageHero from "@/components/page-hero";
import { getHotNotesRanked, HOT_NOTES_PAGE_SIZE, type HotNoteRankedRow } from "@/lib/hot-notes";

export const revalidate = 3600;

export async function generateMetadata() {
  return pageMeta({
    title: "爆文笔记",
    description: "红薯商书院爆文笔记排行榜：达人库达人的火爆笔记，按点赞+评论+转发+收藏排名。",
    path: "/creators",
  });
}

export default async function HotNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  let items: HotNoteRankedRow[] = [];
  let total = 0;
  try {
    const r = await getHotNotesRanked({ page, pageSize: HOT_NOTES_PAGE_SIZE });
    items = publicContent(r.items);
    total = r.total;
  } catch {
    items = [];
  }
  const totalPages = Math.max(1, Math.ceil(total / HOT_NOTES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageHref = (p: number) => (p > 1 ? `/creators?page=${p}` : "/creators");
  return (
    <div className="wrap">
      <PageHero
        title="爆文笔记"
        subLines={[
          "收录达人库里最火的 100 条笔记，按热度排名。",
          "排名按点赞 + 评论 + 转发 + 收藏合计。",
          "前三名详细展示，后面只看标题。",
        ]}
        sticker={{ src: "/stickers/creators.png" }}
      />
      <p style={{ marginTop: 18, fontSize: 14 }}>
        <Link href="/apply/takedown" style={{ color: "var(--red)", fontWeight: 600 }}>
          下架申请入口 →
        </Link>
      </p>
      <p className="count-line">
        共 <strong>{total}</strong> 条爆文笔记，按热度排名（点赞 + 评论 + 转发 + 收藏）
      </p>
      <div style={{ marginTop: 14 }}>
        {items.map((n) =>
          n.rank <= 3 ? (
            <div key={n.id} className="lesson hot-top">
              <span className="thumb">
                <span style={{ fontSize: 20, fontWeight: 800, color: "var(--red)" }}>
                  No.{n.rank}
                </span>
              </span>
              <span>
                <h2>{n.title}</h2>
                <p>
                  {n.creatorName}{" "}
                  <span className={`plat${n.platform === "xiaohongshu" ? " xhs" : ""}`}>
                    {PLATFORM_LABEL[n.platform] ?? n.platform}
                  </span>{" "}
                  · {TRACK_LABEL[n.track] ?? n.track}
                </p>
                {n.creatorBio && <p>{n.creatorBio}</p>}
                <p>
                  点赞 {n.likes.toLocaleString()} · 评论 {n.comments.toLocaleString()} · 转发{" "}
                  {n.shares.toLocaleString()} · 收藏 {n.favorites.toLocaleString()} · 热度{" "}
                  {n.score.toLocaleString()}
                </p>
              </span>
            </div>
          ) : (
            // 第四起只展示笔记名称
            <div key={n.id} className="hot-row">
              <span className="rank">{n.rank}</span>
              <span className="hot-title">{n.title}</span>
            </div>
          ),
        )}
        {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
      </div>
      {totalPages > 1 && (
        <div className="chips" style={{ marginTop: 20 }}>
          {safePage > 1 && (
            <Link href={pageHref(safePage - 1)} className="chip">
              ← 上一页
            </Link>
          )}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={pageHref(p)} className={`chip${p === safePage ? " active" : ""}`}>
              {p}
            </Link>
          ))}
          {safePage < totalPages && (
            <Link href={pageHref(safePage + 1)} className="chip">
              下一页 →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
