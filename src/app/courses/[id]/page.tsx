import { publicContent } from "@/lib/content-guard";
import LessonPlayer from "./lesson-player";
import { uploadedVideoId } from "@/lib/course-playback";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { jsonLdString, pageMeta } from "@/lib/seo";

export const revalidate = 3600;

export async function generateStaticParams() {
  const rows = await db.course
    .findMany({ where: { status: "published" }, select: { id: true }, take: 100 })
    .catch(() => []);
  return rows.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // P0-5：metadata 同样只查已发布内容。
  const c = publicContent(
    await db.course.findUnique({ where: { id, status: "published" } }).catch((e) => {
      console.error("[course detail] query failed", e);
      throw e;
    }),
  );
  return pageMeta({
    title: c?.title ?? "课程详情",
    description: c?.summary ?? "课程详情",
    path: `/courses/${id}`,
  });
}

export default async function CourseDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // P0-5：详情页只展示已发布内容，草稿/下架查不到即 404。
  const c = publicContent(
    await db.course
      .findUnique({
        where: { id, status: "published" },
        include: { lessons: { orderBy: { order: "asc" } }, category: true },
      })
      .catch((e) => {
        console.error("[course detail] query failed", e);
        throw e;
      }),
  );
  if (!c) notFound();
  return (
    <article className="wrap">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString("Course", { name: c.title, description: c.summary }),
        }}
      />
      <div className="page-head">
        <h1>
          {c.isSample ? "" : ""}
          {c.title}
        </h1>
        <p>
          {c.category?.name}
          {c.teacher ? ` · ${c.teacher}` : ""}
          {c.durationMin ? ` · 约 ${c.durationMin} 分钟` : ""}
        </p>
      </div>
      <p style={{ marginTop: 16, lineHeight: 1.75 }}>{c.summary}</p>
      {c.lessons.length > 0 && (
        <section style={{ marginTop: 26 }}>
          <div className="sec-head">
            <h2>课时列表</h2>
          </div>
          <div>
            {c.lessons.map((l) => (
              <div key={l.id} className="lesson">
                <span className="thumb">
                  <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
                <div>
                  <h3>
                    {l.order}. {l.title}
                  </h3>
                  {uploadedVideoId(l.videoUrl) && <LessonPlayer courseId={c.id} lessonId={l.id} />}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {c.sourceUrl ? (
        <p style={{ marginTop: 26 }}>
          <a
            href={c.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{ background: "var(--red)", color: "#fff" }}
          >
            去原平台学习 ↗
          </a>
        </p>
      ) : null}
      <p style={{ marginTop: 22 }}>
        <Link href="/courses" style={{ fontSize: 14, color: "var(--red)" }}>
          ← 返回课程列表
        </Link>
      </p>
    </article>
  );
}
