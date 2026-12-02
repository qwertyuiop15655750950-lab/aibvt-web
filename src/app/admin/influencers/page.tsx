import Link from "next/link";
import { db } from "@/lib/db";
import {
  archiveById,
  createInfluencer,
  deleteContent,
  publishById,
  updateInfluencer,
} from "@/actions/admin";
import { TAG_LABEL } from "@/lib/utils";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

// 达人标签多选 + 素人开关（新建/编辑共用同一组 name，动作里统一解析）。
function TagFields({ tags, amateur }: { tags?: string[]; amateur?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {(["note", "camera", "live"] as const).map((t) => (
        <label key={t} className="flex items-center gap-1">
          <input type="checkbox" name="tags" value={t} defaultChecked={tags?.includes(t)} />{" "}
          {TAG_LABEL[t]}
        </label>
      ))}
      <label className="flex items-center gap-1">
        <input type="checkbox" name="amateur" defaultChecked={amateur} /> 笔记素人（人气达人不显示）
      </label>
    </div>
  );
}

export default async function AdminInfluencersPage() {
  let items: {
    id: string;
    name: string;
    city: string | null;
    followerText: string | null;
    workTitle: string | null;
    workUrl: string | null;
    status: string;
    tags: string[];
    amateur: boolean;
  }[] = [];
  try {
    items = await db.influencer.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  } catch {
    items = [];
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 达人库发布</h1>
      <form action={createInfluencer} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input name="name" required placeholder="达人账号名" className={inputCls} />
        <select name="platform" defaultValue="xiaohongshu" className={inputCls}>
          <option value="xiaohongshu">小红书</option>
          <option value="douyin">抖音</option>
          <option value="shipinhao">视频号</option>
        </select>
        <select name="track" required defaultValue="" className={inputCls}>
          <option value="" disabled>
            选择赛道 *
          </option>
          <option value="meiye">美业</option>
          <option value="meizhuang">美妆</option>
          <option value="lvyou">旅游</option>
          <option value="shenghuo">生活</option>
        </select>
        <input name="city" placeholder="城市（公开才填）" className={inputCls} />
        <input
          name="followerText"
          placeholder="粉丝量级原文（如 75.8万，缺了留空）"
          className={inputCls}
        />
        <input name="workTitle" placeholder="代表作品标题（选填）" className={inputCls} />
        <input name="workUrl" placeholder="代表作品链接（选填）" className={inputCls} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isDirectLink" defaultChecked /> 代表作是单条直链
        </label>
        <TagFields />
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">
          新建达人（草稿）
        </button>
      </form>
      <ul className="mt-6 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <details>
              <summary className="cursor-pointer font-medium">
                {it.name} <span className="text-neutral-400">({it.status})</span>{" "}
                <span className="text-neutral-500">
                  {it.amateur
                    ? "笔记素人"
                    : it.tags.map((t) => TAG_LABEL[t] ?? t).join("、") || "未选标签"}
                </span>{" "}
                · 点击编辑
              </summary>
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await updateInfluencer(it.id, fd);
                }}
                className="mt-3 space-y-2"
              >
                <input name="name" required defaultValue={it.name} className={inputCls} />
                <input name="city" defaultValue={it.city ?? ""} className={inputCls} />
                <input
                  name="followerText"
                  defaultValue={it.followerText ?? ""}
                  className={inputCls}
                />
                <input name="workTitle" defaultValue={it.workTitle ?? ""} className={inputCls} />
                <input name="workUrl" defaultValue={it.workUrl ?? ""} className={inputCls} />
                <TagFields tags={it.tags} amateur={it.amateur} />
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-full border px-3 py-1">保存修改</button>
                </div>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await publishById("influencer", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">发布</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await archiveById("influencer", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">下架</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await deleteContent("influencer", it.id);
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
