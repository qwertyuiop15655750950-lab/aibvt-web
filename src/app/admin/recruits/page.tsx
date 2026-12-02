import Link from "next/link";
import { db } from "@/lib/db";
import {
  archiveById,
  createRecruit,
  deleteContent,
  publishById,
  updateRecruit,
  updateRecruitStatus,
} from "@/actions/admin";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

export default async function AdminRecruitsPage() {
  let items: {
    id: string;
    title: string;
    city: string;
    place: string;
    content: string;
    needCamera: number;
    needLive: number;
    needNote: number;
    needAmateur: number;
    gotCamera: number;
    gotLive: number;
    gotNote: number;
    gotAmateur: number;
    feePerPerson: number | null;
    status: string;
    isSample: boolean;
    owner: { email: string | null } | null;
  }[] = [];
  try {
    items = await db.recruit.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { owner: { select: { email: true } } },
    });
  } catch {
    items = [];
  }
  const samples = items.filter((i) => i.isSample);
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 招募发布</h1>
      <p className="mt-2 text-sm text-neutral-500">
        发布 = 置为 open；下架 = 置为 full。got_* 计数只读，由报名审核通过驱动，不可手改。
      </p>
      <form action={createRecruit} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input name="title" required placeholder="招募标题" className={inputCls} />
        <input name="city" required placeholder="城市" className={inputCls} />
        <input name="place" required placeholder="地点" className={inputCls} />
        <input name="eventAt" type="datetime-local" required className={inputCls} />
        <textarea name="content" rows={3} placeholder="活动内容" className={inputCls} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input
            name="needCamera"
            type="number"
            min={0}
            defaultValue={0}
            placeholder="出镜需招"
            className={inputCls}
          />
          <input
            name="needLive"
            type="number"
            min={0}
            defaultValue={0}
            placeholder="直播需招"
            className={inputCls}
          />
          <input
            name="needNote"
            type="number"
            min={0}
            defaultValue={0}
            placeholder="笔记达人需招"
            className={inputCls}
          />
          <input
            name="needAmateur"
            type="number"
            min={0}
            defaultValue={0}
            placeholder="笔记素人需招"
            className={inputCls}
          />
        </div>
        <input
          name="feePerPerson"
          type="number"
          min={0}
          placeholder="单人费用参考（元，选填）"
          className={inputCls}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isSample" defaultChecked /> 示例条目
        </label>
        {samples.length > 0 && (
          <div>
            <label className="text-sm text-neutral-500">正式替换示例（选填）</label>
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
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">新建招募</button>
      </form>
      <ul className="mt-6 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <details>
              <summary className="cursor-pointer font-medium">
                {it.title}
                {it.isSample ? " 【示例】" : ""}{" "}
                <span className="text-neutral-400">({it.status})</span> · 点击编辑
              </summary>
              <p className="mt-1 text-neutral-500">
                归属：{it.owner ? `商家 ${it.owner.email}` : "平台招募"}
              </p>
              <p className="mt-1 text-neutral-500">
                出镜 {it.gotCamera}/{it.needCamera} · 直播 {it.gotLive}/{it.needLive} · 笔记达人{" "}
                {it.gotNote}/{it.needNote} · 笔记素人 {it.gotAmateur}/{it.needAmateur}
              </p>
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await updateRecruit(it.id, fd);
                }}
                className="mt-3 space-y-2"
              >
                <input name="title" required defaultValue={it.title} className={inputCls} />
                <input name="city" defaultValue={it.city} className={inputCls} />
                <input name="place" defaultValue={it.place} className={inputCls} />
                <textarea name="content" rows={2} defaultValue={it.content} className={inputCls} />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input
                    name="needCamera"
                    type="number"
                    min={0}
                    defaultValue={it.needCamera}
                    className={inputCls}
                  />
                  <input
                    name="needLive"
                    type="number"
                    min={0}
                    defaultValue={it.needLive}
                    className={inputCls}
                  />
                  <input
                    name="needNote"
                    type="number"
                    min={0}
                    defaultValue={it.needNote}
                    className={inputCls}
                  />
                  <input
                    name="needAmateur"
                    type="number"
                    min={0}
                    defaultValue={it.needAmateur}
                    className={inputCls}
                  />
                </div>
                <input
                  name="feePerPerson"
                  type="number"
                  min={0}
                  defaultValue={it.feePerPerson ?? ""}
                  className={inputCls}
                />
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-full border px-3 py-1">保存修改</button>
                </div>
              </form>
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await updateRecruitStatus(it.id, String(fd.get("status") ?? "open"));
                }}
                className="mt-3 flex gap-2"
              >
                <select
                  name="status"
                  defaultValue={it.status}
                  className="rounded-full border px-2 py-1 text-sm"
                >
                  <option value="open">open</option>
                  <option value="closing_soon">closing_soon</option>
                  <option value="full">full</option>
                </select>
                <button className="rounded-full border px-3 py-1">改状态</button>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await publishById("recruit", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">发布（→open）</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await archiveById("recruit", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">下架（→full）</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await deleteContent("recruit", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1 text-red-600">删除</button>
                </form>
              </div>
            </details>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-neutral-400">暂无内容</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
