import Link from "next/link";
import {
  archiveById,
  createAnnouncement,
  deleteContent,
  publishById,
  updateAnnouncement,
} from "@/actions/admin";
import { listAdminAnnouncements, listAnnouncementCategories } from "@/lib/announcements";

export const dynamic = "force-dynamic";

const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

// 筛选分页链接：保留当前筛选条件，只改 page。
function pageHref(base: { status?: string; categoryId?: string; q?: string }, page: number) {
  const p = new URLSearchParams();
  if (base.status) p.set("status", base.status);
  if (base.categoryId) p.set("categoryId", base.categoryId);
  if (base.q) p.set("q", base.q);
  p.set("page", String(page));
  return `/admin/announcements?${p.toString()}`;
}

export default async function AdminAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; categoryId?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status ?? "";
  const categoryId = sp.categoryId ?? "";
  const q = sp.q ?? "";
  let items: Awaited<ReturnType<typeof listAdminAnnouncements>>["items"] = [];
  let total = 0;
  let page = 1;
  let totalPages = 1;
  let categories: { id: string; name: string }[] = [];
  try {
    ({ items, total, page, totalPages } = await listAdminAnnouncements({
      status,
      categoryId,
      q,
      page: sp.page,
    }));
    categories = await listAnnouncementCategories();
  } catch {
    items = [];
  }
  const samples = items.filter((i) => i.isSample);
  const base = { status, categoryId, q };
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 公告发布</h1>
      <form method="get" className="mt-4 flex flex-wrap gap-2 rounded-2xl border p-4">
        <select name="status" defaultValue={status} className="rounded-xl border px-3 py-2 text-sm">
          <option value="">全部状态</option>
          <option value="published">已发布</option>
          <option value="draft">草稿</option>
          <option value="archived">已下架</option>
        </select>
        <select
          name="categoryId"
          defaultValue={categoryId}
          className="rounded-xl border px-3 py-2 text-sm"
        >
          <option value="">全部分类</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          name="q"
          defaultValue={q}
          placeholder="按标题搜索"
          className="rounded-xl border px-3 py-2 text-sm"
        />
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">筛选</button>
        {(status || categoryId || q) && (
          <Link href="/admin/announcements" className="rounded-full border px-4 py-2 text-sm">
            清除筛选
          </Link>
        )}
      </form>
      <form action={createAnnouncement} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input name="title" required placeholder="标题" className={inputCls} />
        <input name="summary" placeholder="摘要" className={inputCls} />
        <textarea
          name="body"
          placeholder="正文（内部解读段落须以“内部解读，非官方原文”开头）"
          rows={3}
          className={inputCls}
        />
        <input name="source" placeholder="来源平台" className={inputCls} />
        <input name="sourceUrl" required placeholder="原文链接（必填）" className={inputCls} />
        <select name="categoryId" defaultValue="" className={inputCls}>
          <option value="">不挂分类</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isSample" defaultChecked /> 示例条目
        </label>
        {samples.length > 0 && (
          <div>
            <label className="text-sm text-neutral-500">
              正式替换示例（选填：新建正式内容并删掉该示例行）
            </label>
            <select name="replaceSampleId" defaultValue="" className={inputCls}>
              <option value="">不替换</option>
              {samples.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
        )}
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">新建公告</button>
      </form>
      <p className="mt-6 text-sm text-neutral-500">
        共 {total} 条 · 第 {page} / {totalPages} 页
      </p>
      <ul className="mt-3 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <p className="font-medium">
              {it.title}
              {it.isSample ? " " : ""} <span className="text-neutral-400">({it.status})</span>
              {it.category ? <span className="text-neutral-400"> · {it.category.name}</span> : ""}
            </p>
            <form
              action={async (fd: FormData) => {
                "use server";
                await updateAnnouncement(it.id, fd);
              }}
              className="mt-3 space-y-2"
            >
              <input name="title" required defaultValue={it.title} className={inputCls} />
              <input name="summary" defaultValue={it.summary} className={inputCls} />
              <input name="source" defaultValue={it.source} className={inputCls} />
              <input name="sourceUrl" required defaultValue={it.sourceUrl} className={inputCls} />
              <select name="categoryId" defaultValue={it.categoryId ?? ""} className={inputCls}>
                <option value="">不挂分类</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-full border px-3 py-1">保存修改</button>
              </div>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              <form
                action={async () => {
                  "use server";
                  await publishById("announcement", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1">发布</button>
              </form>
              <form
                action={async () => {
                  "use server";
                  await archiveById("announcement", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1">下架</button>
              </form>
              <form
                action={async () => {
                  "use server";
                  await deleteContent("announcement", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1 text-red-600">删除</button>
              </form>
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-neutral-400">暂无内容</li>}
      </ul>
      <div className="mt-4 flex items-center gap-2 text-sm">
        {page > 1 ? (
          <Link href={pageHref(base, page - 1)} className="rounded-full border px-4 py-1">
            ← 上一页
          </Link>
        ) : (
          <span className="rounded-full border px-4 py-1 text-neutral-300">← 上一页</span>
        )}
        {page < totalPages ? (
          <Link href={pageHref(base, page + 1)} className="rounded-full border px-4 py-1">
            下一页 →
          </Link>
        ) : (
          <span className="rounded-full border px-4 py-1 text-neutral-300">下一页 →</span>
        )}
      </div>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
