import Link from "next/link";
import { db } from "@/lib/db";
import { resolveTakedown } from "@/actions/admin";

export const dynamic = "force-dynamic";

type TakedownRequest = {
  id: string;
  targetType: string;
  targetId: string;
  detail: string | null;
  createdAt: Date;
};

// 后台“下架申请待办”（P1-12）：读 action = "takedown.request" 的 AuditLog。
// 已处理判定：存在同 targetType + targetId、且创建时间晚于该请求的 takedown.resolved 记录。
export default async function AdminTakedownsPage() {
  let requests: TakedownRequest[] = [];
  let doneIds = new Set<string>();
  try {
    requests = await db.auditLog.findMany({
      where: { action: "takedown.request" },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, targetType: true, targetId: true, detail: true, createdAt: true },
    });
    const resolved = await db.auditLog.findMany({
      where: { action: "takedown.resolved" },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { targetType: true, targetId: true, createdAt: true },
    });
    for (const q of requests) {
      if (
        resolved.some(
          (r) =>
            r.targetType === q.targetType &&
            r.targetId === q.targetId &&
            r.createdAt >= q.createdAt,
        )
      ) {
        doneIds.add(q.id);
      }
    }
  } catch {
    requests = [];
    doneIds = new Set<string>();
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 下架申请待办</h1>
      <p className="mt-2 text-sm text-neutral-500">
        来源：/apply/takedown 下架表单。处理后点“标记已处理”，不要直接删记录。
      </p>
      <ul className="mt-6 space-y-3">
        {requests.map((q) => {
          const done = doneIds.has(q.id);
          return (
            <li key={q.id} className="rounded-2xl border p-4 text-sm">
              <p>
                <span className="font-medium">{q.targetType}</span> · {q.targetId} ·{" "}
                {done ? "已处理" : "待处理"}
              </p>
              <p className="mt-1 text-neutral-500">{q.detail ?? ""}</p>
              <p className="mt-1 text-xs text-neutral-400">{q.createdAt.toLocaleString("zh-CN")}</p>
              {!done && (
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await resolveTakedown(q.targetType, q.targetId, String(fd.get("note") ?? ""));
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    name="note"
                    placeholder="处理说明（选填）"
                    className="flex-1 rounded-full border px-3 py-1 text-sm"
                  />
                  <button className="rounded-full border px-3 py-1">标记已处理</button>
                </form>
              )}
            </li>
          );
        })}
        {requests.length === 0 && <li className="text-sm text-neutral-400">暂无下架申请</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
