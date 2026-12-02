import { redactIdCards } from "@/lib/crypto-id";
import Link from "next/link";
import { db } from "@/lib/db";
import { reviewApplicationAction } from "@/actions/admin";
import { TAG_LABEL } from "@/lib/utils";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "pending", label: "待审核" },
  { key: "approved", label: "已通过" },
  { key: "rejected", label: "已拒绝" },
  { key: "needs_info", label: "待补资料" },
  { key: "all", label: "全部" },
];

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const requested = (await searchParams).status ?? "pending";
  const status = FILTERS.some((item) => item.key === requested) ? requested : "pending";
  let items: {
    id: string;
    city: string;
    track: string;
    tags: string[];
    contact: string;
    email: string | null;
    accountName: string | null;
    accountUrl: string | null;
    status: string;
    reviewNote: string | null;
    recruitId: string | null;
    slotCategory: string | null;
    createdAt: Date;
    recruit: { title: string } | null;
    user: { nickname: string | null; phone: string | null; wechatOpenId: string | null } | null;
  }[] = [];
  let loadError = false;
  try {
    items = await db.application.findMany({
      where: status === "all" ? {} : { status: status as never },
      include: {
        recruit: { select: { title: true } },
        user: { select: { nickname: true, phone: true, wechatOpenId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  } catch {
    loadError = true;
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 报名审核</h1>
      <p className="mt-2 text-sm text-neutral-500">
        小程序和网站提交的报名共用这里的实时数据。审核结果会在用户下次打开“我的”时同步；拒绝必须填写原因。
      </p>
      {loadError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          后台暂时无法连接数据库，以下不是实时数据。请先检查数据库连接，勿据此判断“暂无报名”。
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter.key}
            href={`/admin/applications?status=${filter.key}`}
            className={`rounded-full border px-3 py-1 text-sm ${status === filter.key ? "border-[#ff2442] bg-[#ff2442] text-white" : ""}`}
          >
            {filter.label}
          </Link>
        ))}
      </div>
      <ul className="mt-6 space-y-3">
        {items.map((a) => (
          <li key={a.id} className="rounded-2xl border p-4 text-sm">
            <p>
              <span className="font-medium">
                {redactIdCards(a.user?.nickname || a.accountName || "未命名用户")}
              </span>{" "}
              · {redactIdCards(a.city)} · {a.track} · {a.status}
              {a.reviewNote ? ` · 原因：${redactIdCards(a.reviewNote)}` : ""}
            </p>
            <p className="mt-1 text-neutral-500">
              提交时间：{a.createdAt.toLocaleString("zh-CN")} · 来源：
              {a.user?.wechatOpenId ? "微信小程序" : a.user ? "网站登录账户" : "网站公开表单"}
            </p>
            <p className="mt-1 text-neutral-500">
              联系方式：{redactIdCards(a.contact)}
              {a.email ? ` · 邮箱：${redactIdCards(a.email)}` : ""}
              {a.accountUrl ? ` · 账号链接：${redactIdCards(a.accountUrl)}` : " · 账号链接：未填"}
            </p>
            <p className="mt-1 text-neutral-500">
              自选标签：{a.tags.length ? a.tags.map((t) => TAG_LABEL[t] ?? t).join("、") : "未选"}
            </p>
            {a.recruit && (
              <p className="mt-1 text-neutral-500">
                想参加招募：{a.recruit.title}
                {a.slotCategory ? ` · 已占名额：${a.slotCategory}` : ""}
              </p>
            )}
            {(a.status === "pending" || a.status === "needs_info") && (
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    const slot = String(fd.get("slotCategory") ?? "") || undefined;
                    await reviewApplicationAction(a.id, "approved", undefined, slot as never);
                  }}
                  className="flex gap-2"
                >
                  {a.recruit && (
                    <select
                      name="slotCategory"
                      required
                      defaultValue=""
                      className="rounded-full border px-2 py-1 text-sm"
                    >
                      <option value="" disabled>
                        占用名额类别 *
                      </option>
                      <option value="camera">出镜达人</option>
                      <option value="live">直播达人</option>
                      <option value="note">笔记达人</option>
                      <option value="amateur">笔记素人</option>
                    </select>
                  )}
                  <button className="rounded-full bg-[#ff2442] px-3 py-1 text-white">通过</button>
                </form>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await reviewApplicationAction(a.id, "rejected", String(fd.get("note") ?? ""));
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="note"
                    placeholder="拒绝原因（必填）"
                    className="rounded-full border px-3 py-1 text-sm"
                  />
                  <button className="rounded-full border px-3 py-1">拒绝</button>
                </form>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await reviewApplicationAction(a.id, "needs_info", String(fd.get("note") ?? ""));
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="note"
                    required
                    placeholder="需补充的资料（必填）"
                    className="rounded-full border px-3 py-1 text-sm"
                  />
                  <button className="rounded-full border px-3 py-1">待补充</button>
                </form>
              </div>
            )}
          </li>
        ))}
        {!loadError && items.length === 0 && <li className="text-sm text-neutral-400">暂无申请</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
