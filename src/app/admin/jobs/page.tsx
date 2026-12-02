import Link from "next/link";
import { db } from "@/lib/db";
import { archiveById, createJob, deleteContent, publishById, updateJob } from "@/actions/admin";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

export default async function AdminJobsPage() {
  let items: {
    id: string;
    title: string;
    category: string;
    headcount: number;
    location: string;
    jobType: string;
    experience: string;
    hourlyPay: number | null;
    monthlyPay: number | null;
    requirements: string;
    applyMethod: string;
    status: string;
    isSample: boolean;
  }[] = [];
  try {
    items = await db.job.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  } catch {
    items = [];
  }
  const samples = items.filter((i) => i.isSample);
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 招聘发布</h1>
      <form action={createJob} className="mt-4 space-y-2 rounded-2xl border p-4">
        <input name="title" required placeholder="岗位标题" className={inputCls} />
        <select name="category" required defaultValue="" className={inputCls}>
          <option value="" disabled>
            选择岗位类别 *
          </option>
          <option value="yunying">运营岗</option>
          <option value="neirong">内容岗</option>
          <option value="xiaoyuan">校园岗</option>
        </select>
        <input
          name="headcount"
          type="number"
          min={1}
          defaultValue={1}
          placeholder="招聘人数"
          className={inputCls}
        />
        <input
          name="location"
          placeholder="地点（省份 · 城市，如 江苏 · 无锡）"
          className={inputCls}
        />
        <select name="jobType" defaultValue="" className={inputCls}>
          <option value="">用工类型（不限）</option>
          <option value="兼职">兼职</option>
          <option value="实习">实习</option>
          <option value="全职">全职</option>
        </select>
        <select name="experience" defaultValue="" className={inputCls}>
          <option value="">经验要求（不限）</option>
          <option value="经验不限">经验不限</option>
          <option value="有经验优先">有经验优先</option>
        </select>
        <input
          name="hourlyPay"
          type="number"
          min={0}
          placeholder="时薪（元/小时，可空）"
          className={inputCls}
        />
        <input
          name="monthlyPay"
          type="number"
          min={0}
          placeholder="月薪（元，可空）"
          className={inputCls}
        />
        <textarea name="requirements" rows={3} placeholder="岗位要求" className={inputCls} />
        <input name="applyMethod" placeholder="投递方式" className={inputCls} />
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
        <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">新建招聘</button>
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
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await updateJob(it.id, fd);
                }}
                className="mt-3 space-y-2"
              >
                <input name="title" required defaultValue={it.title} className={inputCls} />
                <input
                  name="headcount"
                  type="number"
                  min={1}
                  defaultValue={it.headcount}
                  className={inputCls}
                />
                <input
                  name="location"
                  defaultValue={it.location}
                  placeholder="地点（省份 · 城市）"
                  className={inputCls}
                />
                <select name="jobType" defaultValue={it.jobType} className={inputCls}>
                  <option value="">用工类型（不限）</option>
                  <option value="兼职">兼职</option>
                  <option value="实习">实习</option>
                  <option value="全职">全职</option>
                </select>
                <select name="experience" defaultValue={it.experience} className={inputCls}>
                  <option value="">经验要求（不限）</option>
                  <option value="经验不限">经验不限</option>
                  <option value="有经验优先">有经验优先</option>
                </select>
                <input
                  name="hourlyPay"
                  type="number"
                  min={0}
                  defaultValue={it.hourlyPay ?? ""}
                  placeholder="时薪（元/小时，可空）"
                  className={inputCls}
                />
                <input
                  name="monthlyPay"
                  type="number"
                  min={0}
                  defaultValue={it.monthlyPay ?? ""}
                  placeholder="月薪（元，可空）"
                  className={inputCls}
                />
                <textarea
                  name="requirements"
                  rows={3}
                  defaultValue={it.requirements}
                  className={inputCls}
                />
                <input name="applyMethod" defaultValue={it.applyMethod} className={inputCls} />
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-full border px-3 py-1">保存修改</button>
                </div>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await publishById("job", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">发布</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await archiveById("job", it.id);
                  }}
                >
                  <button className="rounded-full border px-3 py-1">下架</button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await deleteContent("job", it.id);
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
