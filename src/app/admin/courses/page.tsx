import Link from "next/link";
import { db } from "@/lib/db";
import {
  archiveById,
  createCourse,
  createLesson,
  deleteContent,
  deleteLesson,
  moveLesson,
  publishById,
  updateCourse,
  updateLesson,
} from "@/actions/admin";
import CoursePublisher from "./course-publisher";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";
const DIFF = [
  ["beginner", "新手"],
  ["intermediate", "进阶"],
  ["advanced", "高阶"],
] as const;
const SOURCE = [
  ["owned", "自有"],
  ["external", "外链"],
  ["licensed", "授权"],
] as const;

export default async function AdminCoursesPage() {
  let items: {
    id: string;
    title: string;
    summary: string;
    teacher: string | null;
    sourceUrl: string | null;
    durationMin: number | null;
    status: string;
    isSample: boolean;
    categoryId: string;
    difficulty: string;
    source: string;
    coverUrl: string | null;
    lessons: {
      id: string;
      order: number;
      title: string;
      content: string | null;
      videoUrl: string | null;
    }[];
  }[] = [];
  let cats: { id: string; name: string }[] = [];
  let loadError = false;
  try {
    items = await db.course.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { lessons: { orderBy: { order: "asc" } } },
    });
    cats = await db.category.findMany({ where: { scope: "course" }, orderBy: { sort: "asc" } });
  } catch {
    items = [];
    cats = [];
    loadError = true;
  }
  const samples = items.filter((i) => i.isSample);
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 课程发布</h1>
      {loadError ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          数据库连接失败，无法读取课程。请恢复连接后再发布或编辑，这不表示课程已被删除。
        </p>
      ) : (
        <CoursePublisher
          action={createCourse}
          categories={cats}
          samples={samples.map((s) => ({ id: s.id, title: s.title }))}
        />
      )}
      <ul className="mt-6 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <details>
              <summary className="cursor-pointer font-medium">
                {it.title}
                {it.isSample ? " 【示例】" : ""}{" "}
                <span className="text-neutral-400">
                  ({it.status}) · {it.lessons.length} 课时 · 点击编辑
                </span>
              </summary>
              {it.coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={it.coverUrl}
                  alt=""
                  className="mt-2 h-24 w-auto rounded-lg border object-cover"
                />
              )}
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await updateCourse(it.id, fd);
                }}
                className="mt-3 space-y-2"
              >
                <input name="title" required defaultValue={it.title} className={inputCls} />
                <input name="summary" defaultValue={it.summary} className={inputCls} />
                <select name="categoryId" defaultValue={it.categoryId} className={inputCls}>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <select name="difficulty" defaultValue={it.difficulty} className={inputCls}>
                    {DIFF.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <select name="source" defaultValue={it.source} className={inputCls}>
                    {SOURCE.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <input name="teacher" defaultValue={it.teacher ?? ""} className={inputCls} />
                <input name="sourceUrl" defaultValue={it.sourceUrl ?? ""} className={inputCls} />
                <input
                  name="durationMin"
                  type="number"
                  min={0}
                  defaultValue={it.durationMin ?? ""}
                  className={inputCls}
                />
                <input
                  name="cover"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className={inputCls}
                />
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-full border px-3 py-1">保存修改</button>
                </div>
              </form>
              <div className="mt-4 rounded-xl bg-neutral-50 p-3">
                <p className="text-xs font-medium text-neutral-500">课时（按顺序展示）</p>
                <ul className="mt-2 space-y-2">
                  {it.lessons.map((l, li) => (
                    <li key={l.id} className="rounded-lg border bg-white p-2">
                      <p className="text-sm">
                        第 {l.order} 节 · {l.title}
                      </p>
                      <form
                        action={async (fd: FormData) => {
                          "use server";
                          await updateLesson(l.id, fd);
                        }}
                        className="mt-2 space-y-1"
                      >
                        <input name="title" required defaultValue={l.title} className={inputCls} />
                        <textarea
                          name="content"
                          defaultValue={l.content ?? ""}
                          placeholder="课时内容"
                          className={inputCls}
                          rows={2}
                        />
                        <input
                          name="videoUrl"
                          defaultValue={l.videoUrl ?? ""}
                          placeholder="视频链接（选填）"
                          className={inputCls}
                        />
                        <div className="flex gap-2">
                          <button className="rounded-full border px-3 py-1 text-xs">
                            保存课时
                          </button>
                          {li > 0 && (
                            <button
                              formAction={async () => {
                                "use server";
                                await moveLesson(l.id, "up");
                              }}
                              className="rounded-full border px-3 py-1 text-xs"
                            >
                              上移
                            </button>
                          )}
                          {li < it.lessons.length - 1 && (
                            <button
                              formAction={async () => {
                                "use server";
                                await moveLesson(l.id, "down");
                              }}
                              className="rounded-full border px-3 py-1 text-xs"
                            >
                              下移
                            </button>
                          )}
                        </div>
                      </form>
                      <form
                        action={async () => {
                          "use server";
                          await deleteLesson(l.id);
                        }}
                        className="mt-1"
                      >
                        <button className="rounded-full border px-3 py-1 text-xs text-red-600">
                          删除课时
                        </button>
                      </form>
                    </li>
                  ))}
                  {it.lessons.length === 0 && (
                    <li className="text-xs text-neutral-400">还没有课时</li>
                  )}
                </ul>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await createLesson(it.id, fd);
                  }}
                  className="mt-3 space-y-2"
                >
                  <input name="title" required placeholder="新增课时标题" className={inputCls} />
                  <textarea
                    name="content"
                    placeholder="课时内容（选填）"
                    className={inputCls}
                    rows={2}
                  />
                  <input name="videoUrl" placeholder="视频链接（选填）" className={inputCls} />
                  <button className="rounded-full bg-neutral-900 px-3 py-1 text-xs text-white">
                    添加课时
                  </button>
                </form>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await publishById("course", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">发布</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await archiveById("course", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">下架</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await deleteContent("course", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1 text-red-600">删除</button>
                </form>
              </div>
            </details>
          </li>
        ))}
        {!loadError && items.length === 0 && <li className="text-sm text-neutral-400">暂无内容</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
