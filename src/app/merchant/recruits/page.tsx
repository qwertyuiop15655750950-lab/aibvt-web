import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  createMerchantRecruit,
  updateMerchantRecruit,
  type MerchantRecruitData,
  type RecruitStatusInput,
} from "@/actions/merchant-recruits";

export const dynamic = "force-dynamic";
const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

const STATUS_LABELS: Record<string, string> = {
  open: "招募中",
  closing_soon: "即将截止",
  full: "已招满",
};

/** Session user + approved-merchant gate (DB, not session claims). */
async function currentMerchant() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/auth/signin");
  const user = await db.user.findUnique({ where: { id: userId }, include: { verification: true } });
  if (!user) redirect("/auth/signin");
  const approved =
    user.status === "active" &&
    user.memberType === "merchant" &&
    user.verification?.status === "approved";
  return { user, approved };
}

function numOf(fd: FormData, key: string): number | undefined {
  const v = fd.get(key);
  if (v === null || v === "") return undefined;
  return parseInt(String(v), 10);
}

function parseRecruitForm(fd: FormData): MerchantRecruitData {
  const statusRaw = String(fd.get("status") ?? "open");
  const feeRaw = fd.get("feePerPerson");
  return {
    title: String(fd.get("title") ?? ""),
    city: String(fd.get("city") ?? ""),
    place: String(fd.get("place") ?? ""),
    eventAt: String(fd.get("eventAt") ?? ""),
    content: String(fd.get("content") ?? ""),
    needCamera: numOf(fd, "needCamera"),
    needLive: numOf(fd, "needLive"),
    needNote: numOf(fd, "needNote"),
    needAmateur: numOf(fd, "needAmateur"),
    gotCamera: numOf(fd, "gotCamera"),
    gotLive: numOf(fd, "gotLive"),
    gotNote: numOf(fd, "gotNote"),
    gotAmateur: numOf(fd, "gotAmateur"),
    feePerPerson: feeRaw === null || feeRaw === "" ? null : parseInt(String(feeRaw), 10),
    status: (["open", "closing_soon", "full"].includes(statusRaw)
      ? statusRaw
      : "open") as RecruitStatusInput,
  };
}

function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function createAction(fd: FormData) {
  const { user } = await currentMerchant();
  const r = await createMerchantRecruit(user.id, parseRecruitForm(fd));
  if (!r.ok) throw new Error(r.error ?? "创建失败");
  revalidatePath("/merchant/recruits");
  revalidatePath("/recruits");
  if (r.id) revalidatePath(`/recruits/${r.id}`);
}

async function updateAction(id: string, fd: FormData) {
  const { user } = await currentMerchant();
  const r = await updateMerchantRecruit(user.id, id, parseRecruitForm(fd));
  if (!r.ok) throw new Error(r.error ?? "保存失败");
  revalidatePath("/merchant/recruits");
  revalidatePath("/recruits");
  revalidatePath(`/recruits/${id}`);
}

type MerchantRecruitRow = {
  id: string;
  title: string;
  city: string;
  place: string;
  eventAt: Date;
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
};

export default async function MerchantRecruitsPage() {
  const { user, approved } = await currentMerchant();
  let items: MerchantRecruitRow[] = [];
  if (approved) {
    try {
      items = await db.recruit.findMany({
        where: { ownerId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      });
    } catch {
      items = [];
    }
  }
  // 单一 h1：未核实分支与正常分支共用同一标题（SEO 测试按文件计 h1 数）。
  return (
    <div>
      <h1 className="text-2xl font-bold">我的招募</h1>
      {!approved ? (
        <>
          <p className="mt-4 text-sm text-neutral-500">
            仅通过实名核实的商家会员可管理招募。
            {user.verification?.status === "pending" && "您的核实资料正在人工审核中，请稍候。"}
            {user.verification?.status === "needs_info" &&
              "您的核实资料需要补充，请按审核备注重新提交。"}
            {user.verification?.status === "rejected" && "您的核实未通过，请按审核原因重新提交。"}
          </p>
          <p className="mt-4 text-sm">
            <Link
              href={user.verification ? "/auth/verify-pending" : "/auth/signup"}
              className="text-[#ff2442]"
            >
              {user.verification ? "查看核实进度 →" : "去提交实名核实 →"}
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-neutral-500">
            已招 /
            还需人数由您手动录入真实数字，前台招募页显示的即此处录入的数字；已招人数不得大于对应需招人数（需招为
            0 的类别除外）。
          </p>
          <form
            action={async (fd: FormData) => {
              "use server";
              await createAction(fd);
            }}
            className="mt-4 space-y-2 rounded-2xl border p-4"
          >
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
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input
                name="gotCamera"
                type="number"
                min={0}
                defaultValue={0}
                placeholder="出镜已招"
                className={inputCls}
              />
              <input
                name="gotLive"
                type="number"
                min={0}
                defaultValue={0}
                placeholder="直播已招"
                className={inputCls}
              />
              <input
                name="gotNote"
                type="number"
                min={0}
                defaultValue={0}
                placeholder="笔记达人已招"
                className={inputCls}
              />
              <input
                name="gotAmateur"
                type="number"
                min={0}
                defaultValue={0}
                placeholder="笔记素人已招"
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
            <select name="status" defaultValue="open" className={inputCls}>
              <option value="open">招募中</option>
              <option value="closing_soon">即将截止</option>
              <option value="full">已招满</option>
            </select>
            <button className="rounded-full bg-[#ff2442] px-4 py-2 text-sm text-white">
              新建招募
            </button>
          </form>
          <ul className="mt-6 space-y-3">
            {items.map((it) => (
              <li key={it.id} className="rounded-2xl border p-4 text-sm">
                <p className="font-medium">
                  {it.title}{" "}
                  <span className="text-neutral-500">
                    ({STATUS_LABELS[it.status] ?? it.status})
                  </span>
                </p>
                <p className="mt-1 text-neutral-500">
                  出镜 {it.gotCamera}/{it.needCamera} · 直播 {it.gotLive}/{it.needLive} · 笔记达人{" "}
                  {it.gotNote}/{it.needNote} · 笔记素人 {it.gotAmateur}/{it.needAmateur}
                </p>
                <p className="mt-1 text-neutral-500">
                  地点：{it.city} {it.place} · 时间：{it.eventAt.toLocaleString("zh-CN")} ·
                  费用参考：{it.feePerPerson ?? "—"} 元/人
                </p>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await updateAction(it.id, fd);
                  }}
                  className="mt-3 space-y-2"
                >
                  <input name="title" required defaultValue={it.title} className={inputCls} />
                  <input name="city" defaultValue={it.city} className={inputCls} />
                  <input name="place" defaultValue={it.place} className={inputCls} />
                  <input
                    name="eventAt"
                    type="datetime-local"
                    required
                    defaultValue={toLocalInput(it.eventAt)}
                    className={inputCls}
                  />
                  <textarea
                    name="content"
                    rows={2}
                    defaultValue={it.content}
                    className={inputCls}
                  />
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
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <input
                      name="gotCamera"
                      type="number"
                      min={0}
                      defaultValue={it.gotCamera}
                      className={inputCls}
                    />
                    <input
                      name="gotLive"
                      type="number"
                      min={0}
                      defaultValue={it.gotLive}
                      className={inputCls}
                    />
                    <input
                      name="gotNote"
                      type="number"
                      min={0}
                      defaultValue={it.gotNote}
                      className={inputCls}
                    />
                    <input
                      name="gotAmateur"
                      type="number"
                      min={0}
                      defaultValue={it.gotAmateur}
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
                  <select name="status" defaultValue={it.status} className={inputCls}>
                    <option value="open">招募中</option>
                    <option value="closing_soon">即将截止</option>
                    <option value="full">已招满</option>
                  </select>
                  <div className="flex flex-wrap gap-2">
                    <button className="rounded-full border px-3 py-1">保存修改</button>
                  </div>
                </form>
                <p className="mt-3 text-sm">
                  <Link href={`/recruits/${it.id}`} className="text-[#ff2442]">
                    前台查看 →
                  </Link>
                </p>
              </li>
            ))}
            {items.length === 0 && (
              <li className="text-sm text-neutral-500">暂无招募，先新建一条吧</li>
            )}
          </ul>
          <p className="mt-4 text-sm">
            <Link href="/" className="text-[#ff2442]">
              ← 返回首页
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
