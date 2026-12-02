import Link from "next/link";
import { createCarouselSlide, deleteCarouselSlide, updateCarouselSlide } from "@/actions/admin";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

// 首页 Hero 右侧轮播管理：直接上传图片，最多 5 张启用。
export default async function AdminCarouselPage() {
  let items: { id: string; imageUrl: string; alt: string; sort: number; isActive: boolean }[] = [];
  try {
    items = await db.carouselSlide.findMany({ orderBy: { sort: "asc" } });
  } catch {
    items = [];
  }
  const activeCount = items.filter((i) => i.isActive).length;
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 首页轮播</h1>
      <p className="mt-2 text-sm text-neutral-500">
        首页 Hero 右侧白卡轮播，固定 3:2 比例、居中裁切。最多 5 张启用（当前已启用 {activeCount}{" "}
        张），第 6 张启用会被拒绝。 图片只接受 jpg/png/webp，单张不得超过 5MB。
      </p>
      <form action={createCarouselSlide} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          className={inputCls}
        />
        <input name="alt" placeholder="图片说明（无障碍 alt，可空）" className={inputCls} />
        <input
          name="sort"
          type="number"
          defaultValue={items.length + 1}
          placeholder="排序（数字越小越靠前）"
          className={inputCls}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked /> 启用
        </label>
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">
          上传轮播图
        </button>
      </form>
      <p className="mt-6 text-sm text-neutral-500">
        共 {items.length} 张 · 已启用 {activeCount} / 5 张
      </p>
      <ul className="mt-3 space-y-3">
        {items.map((it) => (
          <li key={it.id} className="rounded-2xl border p-4 text-sm">
            <img
              src={it.imageUrl}
              alt={it.alt || "轮播图"}
              className="aspect-[3/2] w-full max-w-xs rounded-lg object-cover"
            />
            <p className="mt-2 break-all font-medium">
              {it.imageUrl}{" "}
              <span className="text-neutral-400">({it.isActive ? "启用" : "停用"})</span>
            </p>
            <form
              action={async (fd: FormData) => {
                "use server";
                await updateCarouselSlide(it.id, fd);
              }}
              className="mt-3 space-y-2"
            >
              <input name="alt" defaultValue={it.alt} placeholder="图片说明" className={inputCls} />
              <input name="sort" type="number" defaultValue={it.sort} className={inputCls} />
              <select
                name="isActive"
                defaultValue={it.isActive ? "on" : "off"}
                className={inputCls}
              >
                <option value="on">启用</option>
                <option value="off">停用</option>
              </select>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-full border px-3 py-1">保存修改</button>
              </div>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              <form
                action={async () => {
                  "use server";
                  await deleteCarouselSlide(it.id);
                }}
              >
                <button className="rounded-full border px-3 py-1 text-red-600">删除</button>
              </form>
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-neutral-400">暂无轮播图</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
