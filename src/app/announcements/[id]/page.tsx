import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { jsonLdString, pageMeta } from "@/lib/seo";
import { formatDate } from "@/lib/utils";

export const revalidate = 3600;

export async function generateStaticParams() {
  const rows = await db.announcement
    .findMany({ where: { status: "published" }, select: { id: true }, take: 100 })
    .catch(() => []);
  return rows.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // P0-5：metadata 同样只查已发布内容，避免草稿标题泄露进 metadata。
  const a = publicContent(
    await db.announcement.findUnique({ where: { id, status: "published" } }).catch((e) => {
      console.error("[announcement detail] query failed", e);
      throw e;
    }),
  );
  return pageMeta({
    title: a?.title ?? "公告详情",
    description: a?.summary ?? "公告详情",
    path: `/announcements/${id}`,
  });
}

export default async function AnnouncementDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // P0-5：详情页只展示已发布内容，草稿/下架查不到即 404。
  const a = publicContent(
    await db.announcement
      .findUnique({ where: { id, status: "published" }, include: { category: true } })
      .catch((e) => {
        console.error("[announcement detail] query failed", e);
        throw e;
      }),
  );
  if (!a) notFound();
  const [interpretation, ...rest] = (a.body ?? "").split("内部解读，非官方原文");
  return (
    <article className="wrap">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString("Article", { headline: a.title, datePublished: a.publishedAt }),
        }}
      />
      <div className="page-head">
        <h1>
          {a.isSample ? "" : ""}
          {a.title}
        </h1>
        <p>
          {formatDate(a.publishedAt)} · 来源：{a.source}
          {a.status === "archived" ? " · 已作废（原文保留）" : ""}
        </p>
      </div>
      {a.tags.length > 0 && (
        <p style={{ fontSize: 13, color: "var(--gray-2)", marginTop: 4 }}>
          标签：{a.tags.join("、")}
        </p>
      )}
      {a.audience.length > 0 && (
        <p style={{ fontSize: 13, color: "var(--gray-2)", marginTop: 4 }}>
          适用对象：{a.audience.join("、")}
        </p>
      )}
      <div style={{ whiteSpace: "pre-wrap", marginTop: 18, lineHeight: 1.75 }}>
        {rest.length ? interpretation : a.body}
      </div>
      {rest.length > 0 && (
        <section className="backend-note" style={{ marginTop: 20 }}>
          <h3>内部解读，非官方原文</h3>
          <p>{rest.join("内部解读，非官方原文")}</p>
        </section>
      )}
      {a.sourceUrl ? (
        <p style={{ marginTop: 22, fontSize: 14 }}>
          <a
            href={a.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--red)", fontWeight: 600 }}
          >
            查看原文（{a.source}）↗
          </a>
        </p>
      ) : (
        <p style={{ marginTop: 22, fontSize: 14, color: "var(--gray-2)" }}>原文链接待发布</p>
      )}
      <p style={{ marginTop: 22 }}>
        <Link href="/announcements" style={{ fontSize: 14, color: "var(--red)" }}>
          ← 返回公告中心
        </Link>
      </p>
    </article>
  );
}
