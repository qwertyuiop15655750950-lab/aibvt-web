import Link from "next/link";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { reviewVerification } from "@/actions/verification";
import { maskStoredIdCard, redactIdCards } from "@/lib/crypto-id";
import { verifiedAgent } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  pending: "待审核",
  approved: "已通过",
  rejected: "已拒绝",
  needs_info: "待补充资料",
};

const MEMBER_TYPE_LABELS: Record<string, string> = {
  merchant: "企业",
  creator: "老师",
  agent: "代理商",
};

const FILTERS = [
  { key: "pending", label: "待审核" },
  { key: "approved", label: "已通过" },
  { key: "rejected", label: "已拒绝" },
  { key: "needs_info", label: "待补充资料" },
  { key: "all", label: "全部" },
];

const DOCS: {
  key: "licenseFile" | "studentCardFile" | "idFrontFile" | "idBackFile";
  label: string;
}[] = [
  { key: "licenseFile", label: "营业执照" },
  { key: "studentCardFile", label: "学生证" },
  { key: "idFrontFile", label: "身份证正面" },
  { key: "idBackFile", label: "身份证反面" },
];

type VerificationRow = {
  id: string;
  memberType: string;
  status: string;
  realName: string;
  phone: string;
  idCardNo: string;
  businessName: string | null;
  businessLicenseNo: string | null;
  school: string | null;
  studentId: string | null;
  licenseFile: string | null;
  studentCardFile: string | null;
  idFrontFile: string | null;
  idBackFile: string | null;
  note: string | null;
  assignedAgentId: string | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  createdAt: Date;
  user: {
    email: string | null;
    nickname: string | null;
    phone: string | null;
    wechatOpenId: string | null;
  };
};

async function reviewAction(
  id: string,
  decision: "approved" | "rejected" | "needs_info",
  note?: string,
) {
  const actor = await requireRole("admin");
  const r = await reviewVerification(id, decision, note, actor.id);
  if (!r.ok) throw new Error(r.error ?? "审核失败");
  revalidatePath("/admin/verifications");
  revalidatePath("/admin");
}

async function assignAgent(id: string, agentId: string) {
  const actor = await requireRole("admin");
  await db.$transaction(async (tx) => {
    if (
      agentId &&
      !(await tx.user.findFirst({ where: { id: agentId, ...verifiedAgent }, select: { id: true } }))
    ) {
      throw new Error("只能指派给已核实且启用的代理商");
    }
    const result = await tx.verification.updateMany({
      where: { id, status: "pending", memberType: { in: ["merchant", "creator"] } },
      data: { assignedAgentId: agentId || null },
    });
    if (!result.count) throw new Error("该申请已处理或不支持指派");
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "verification.assign-agent",
        targetType: "verification",
        targetId: id,
        detail: agentId || null,
      },
    });
  });
  revalidatePath("/admin/verifications");
}

export default async function AdminVerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const rawStatus = sp.status ?? "pending";
  const status = FILTERS.some((f) => f.key === rawStatus) ? rawStatus : "pending";
  const where = status === "all" ? {} : { status: status as never };
  let items: VerificationRow[] = [];
  let agents: {
    id: string;
    nickname: string | null;
    verification: { businessName: string | null } | null;
  }[] = [];
  let loadError = false;
  try {
    items = await db.verification.findMany({
      where,
      include: {
        user: { select: { email: true, nickname: true, phone: true, wechatOpenId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    agents = await db.user.findMany({
      where: verifiedAgent,
      orderBy: { id: "asc" },
      select: { id: true, nickname: true, verification: { select: { businessName: true } } },
    });
  } catch {
    loadError = true;
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 人工核实</h1>
      <p className="mt-2 text-sm text-neutral-500">
        小程序与网站身份申请共用这里的实时数据：批准后企业、老师或代理商才获得对应权限；拒绝与要求补资料必须填写原因。证件图只经受保护路由查看，不公开。
      </p>
      {loadError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          后台暂时无法连接数据库，以下不是实时数据。请先检查数据库连接，勿据此判断“暂无身份申请”。
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/admin/verifications?status=${f.key}`}
            className={`rounded-full border px-3 py-1 text-sm ${status === f.key ? "border-[#ff2442] bg-[#ff2442] text-white" : ""}`}
          >
            {f.label}
          </Link>
        ))}
      </div>
      <ul className="mt-6 space-y-3">
        {items.map((v) => (
          <li key={v.id} className="rounded-2xl border p-4 text-sm">
            <p>
              <span className="font-medium">{redactIdCards(v.realName)}</span> ·{" "}
              {MEMBER_TYPE_LABELS[v.memberType] ?? v.memberType} ·{" "}
              {STATUS_LABELS[v.status] ?? v.status}
            </p>
            <p className="mt-1 text-neutral-500">
              账号：{v.user.nickname || v.user.phone || v.user.email || "未命名用户"} · 来源：
              {v.user.wechatOpenId ? "微信小程序" : "网站账户"}
            </p>
            <p className="mt-1 text-neutral-500">
              手机号：{v.phone} · 身份证号：{maskStoredIdCard(v.idCardNo)}
              {v.memberType !== "creator"
                ? ` · 主体：${redactIdCards(v.businessName) ?? ""}${v.businessLicenseNo ? `（${redactIdCards(v.businessLicenseNo)}）` : ""}`
                : ` · 学校：${redactIdCards(v.school) ?? ""} · 学号：${redactIdCards(v.studentId) ?? ""}`}
            </p>
            <p className="mt-1 text-neutral-500">
              提交时间：{v.createdAt.toLocaleString("zh-CN")}
              {v.reviewedAt ? ` · 审核时间：${v.reviewedAt.toLocaleString("zh-CN")}` : ""}
              {v.note ? ` · 备注：${redactIdCards(v.note)}` : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {DOCS.filter((d) => v[d.key]).map((d) => {
                const href = `/api/admin/verification-file?file=${encodeURIComponent(v[d.key] as string)}`;
                return (
                  <a key={d.key} href={href} target="_blank" rel="noreferrer" className="block">
                    <span className="text-xs text-neutral-500">{d.label}（点开看大图）</span>
                    <img
                      src={href}
                      alt={d.label}
                      className="mt-1 h-28 w-auto rounded-lg border object-cover"
                    />
                  </a>
                );
              })}
            </div>
            {v.status === "pending" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await reviewAction(v.id, "approved");
                  }}
                >
                  <button className="rounded-full bg-[#ff2442] px-3 py-1 text-white">批准</button>
                </form>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await reviewAction(v.id, "rejected", String(fd.get("note") ?? ""));
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="note"
                    required
                    placeholder="拒绝原因（必填）"
                    className="rounded-full border px-3 py-1 text-sm"
                  />
                  <button className="rounded-full border px-3 py-1">拒绝</button>
                </form>
                <form
                  action={async (fd: FormData) => {
                    "use server";
                    await reviewAction(v.id, "needs_info", String(fd.get("note") ?? ""));
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="note"
                    required
                    placeholder="需补充的资料（必填）"
                    className="rounded-full border px-3 py-1 text-sm"
                  />
                  <button className="rounded-full border px-3 py-1">要求补资料</button>
                </form>
              </div>
            )}
            {v.status === "pending" && ["merchant", "creator"].includes(v.memberType) && (
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await assignAgent(v.id, String(fd.get("agent") ?? ""));
                }}
                className="mt-3 flex gap-2"
              >
                <select name="agent" aria-label="指派代理商" defaultValue={v.assignedAgentId ?? ""}>
                  <option value="">不授权代理商</option>
                  {agents.map((a) => (
                    <option value={a.id} key={a.id}>
                      {redactIdCards(a.verification?.businessName || a.nickname || a.id)}
                    </option>
                  ))}
                </select>
                <button className="rounded-full border px-3 py-1">保存授权</button>
              </form>
            )}
          </li>
        ))}
        {!loadError && items.length === 0 && <li className="text-sm text-neutral-400">暂无记录</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
