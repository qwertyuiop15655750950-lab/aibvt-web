import Link from "next/link";
import { db } from "@/lib/db";
import {
  archiveById,
  createCreator,
  deleteContent,
  publishById,
  updateCreator,
} from "@/actions/admin";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

export default async function AdminCreatorsPage() {
  let items: {
    id: string;
    name: string;
    track: string | null;
    bio: string | null;
    homeUrl: string;
    featuredTitle: string | null;
    featuredUrl: string | null;
    status: string;
    isSample: boolean;
  }[] = [];
  try {
    items = await db.creator.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  } catch {
    items = [];
  }
  const samples = items.filter((i) => i.isSample);
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 博主发布</h1>
      <p role="alert" className="mt-4 rounded-xl border border-red-600 p-4 font-bold text-red-700">
        旧版已弃用，请前往达人库或爆文管理；此页修改不会更新公开达人库或爆文榜。
      </p>
      <form action={createCreator} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input name="name" required placeholder="博主姓名" className={inputCls} />
        <select name="platform" defaultValue="xiaohongshu" className={inputCls}>
          <option value="xiaohongshu">小红书</option>
          <option value="douyin">抖音</option>
          <option value="shipinhao">视频号</option>
        </select>
        <input name="track" placeholder="赛道标签（选填）" className={inputCls} />
        <input name="bio" placeholder="简介（选填）" className={inputCls} />
        <input
          name="homeUrl"
          required
          placeholder="原平台账号主页链接（必填）"
          className={inputCls}
        />
        <input name="featuredTitle" placeholder="代表作品标题（选填）" className={inputCls} />
        <input name="featuredUrl" placeholder="代表作品外链（选填）" className={inputCls} />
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
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">新建博主</button>
      </form>
      <ul className="mt-6 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <p className="font-medium">
              {it.name}
              {it.isSample ? " 【示例】" : ""}{" "}
              <span className="text-neutral-400">({it.status})</span>
            </p>
            <form
              action={async (fd: FormData) => {
                "use server";
                await updateCreator(it.id, fd);
              }}
              className="mt-3 space-y-2"
            >
              <input name="name" required defaultValue={it.name} className={inputCls} />
              <input name="track" defaultValue={it.track ?? ""} className={inputCls} />
              <input name="bio" defaultValue={it.bio ?? ""} className={inputCls} />
              <input name="homeUrl" required defaultValue={it.homeUrl} className={inputCls} />
              <input
                name="featuredTitle"
                defaultValue={it.featuredTitle ?? ""}
                className={inputCls}
              />
              <input name="featuredUrl" defaultValue={it.featuredUrl ?? ""} className={inputCls} />
              <div className="flex flex-wrap gap-2">
                <button className="rounded-full border px-3 py-1">保存修改</button>
              </div>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              <form
                action={async () => {
                  "use server";
                  await publishById("creator", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1">发布</button>
              </form>
              <form
                action={async () => {
                  "use server";
                  await archiveById("creator", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1">下架</button>
              </form>
              <form
                action={async () => {
                  "use server";
                  await deleteContent("creator", it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1 text-red-600">删除</button>
              </form>
            </div>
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
