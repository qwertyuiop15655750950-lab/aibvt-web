import { publicContent, publicText } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { buildCourseSearchQuery } from "@/lib/search";
import { pageMeta } from "@/lib/seo";
import PageHero from "@/components/page-hero";

export const revalidate = 3600;

export async function generateMetadata() {
  return pageMeta({
    title: "培训课程",
    description: "红薯商书院培训课程：小红书本地生活 8 大分类课程介绍。",
    path: "/courses",
  });
}

const DIFF = { beginner: "新手", intermediate: "进阶", advanced: "高阶" } as Record<string, string>;

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; difficulty?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const q = typeof sp.q === "string" ? publicText(sp.q.trim()) : "";
  let items: {
    id: string;
    title: string;
    summary: string;
    difficulty: string;
    teacher: string | null;
    categoryId: string | null;
  }[] = [];
  let cats: { id: string; name: string }[] = [];
  try {
    cats = await db.category.findMany({ where: { scope: "course" }, orderBy: { sort: "asc" } });
    if (q) {
      const sq = buildCourseSearchQuery(q);
      const rows = (await db.$queryRawUnsafe(sq.sql, ...sq.params)) as {
        id: string;
        title: string;
        summary: string;
      }[];
      const found = await db.course.findMany({
        where: {
          id: { in: rows.map((r) => r.id) },
          status: "published",
          ...(sp.difficulty ? { difficulty: sp.difficulty as never } : {}),
        },
      });
      const order = new Map(rows.map((r, i) => [r.id, i]));
      items = found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    } else {
      items = await db.course.findMany({
        where: {
          status: "published",
          ...(sp.difficulty ? { difficulty: sp.difficulty as never } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        skip: (page - 1) * 20,
      });
    }
  } catch {
    items = [];
    cats = [];
  }
  items = publicContent(items);
  cats = publicContent(cats);
  const catById = new Map(cats.map((c) => [c.id, c.name]));
  return (
    <div className="wrap">
      <PageHero
        title="培训课程"
        subLines={[
          "8 大分类 · 课程介绍。",
          "从入门到进阶，跟着课程一步步学。",
          "学完就能上手做账号、发笔记。",
        ]}
        sticker={{ src: "/stickers/courses.png" }}
      />
      <div className="chips">
        {cats.map((c) => (
          <span key={c.id} className="chip">
            {c.name}
          </span>
        ))}
      </div>
      <form
        method="get"
        style={{ display: "flex", gap: 10, alignItems: "flex-end", marginTop: 18 }}
      >
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <input name="q" defaultValue={q} placeholder="搜索课程" />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <select name="difficulty" defaultValue={sp.difficulty ?? ""}>
            <option value="">全部难度</option>
            <option value="beginner">新手</option>
            <option value="intermediate">进阶</option>
            <option value="advanced">高阶</option>
          </select>
        </div>
        <button type="submit" className="chip active">
          搜索
        </button>
      </form>
      <div style={{ marginTop: 18 }}>
        {items.map((c) => {
          const catName = catById.get(c.categoryId ?? "") ?? "";
          const meta = [catName, c.teacher].filter(Boolean).join(" · ") || c.summary;
          return (
            <Link key={c.id} className="lesson" href={`/courses/${c.id}`}>
              <span className="thumb">
                <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span>
                <h2>{c.title}</h2>
                <p>{meta}</p>
              </span>
              <span className="ext">{DIFF[c.difficulty] ?? c.difficulty}</span>
            </Link>
          );
        })}
        {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
      </div>
      <p className="count-line">每页 20 条 · 第 {page} 页</p>
    </div>
  );
}
