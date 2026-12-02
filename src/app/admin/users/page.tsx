import { redactIdCards } from "@/lib/crypto-id";
import Link from "next/link";
import { db } from "@/lib/db";
import { currentUser, requireRole } from "@/lib/auth";
import { setUserRole, suspendUser } from "@/actions/admin";
import { revalidatePath } from "next/cache";
import { verifiedAgent } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";

const MEMBER_TYPE_LABELS: Record<string, string> = {
  student: "学生",
  merchant: "企业",
  creator: "老师",
  agent: "代理商",
};
const VERIFY_STATUS_LABELS: Record<string, string> = {
  pending: "核实待审核",
  approved: "核实已通过",
  rejected: "核实已拒绝",
  needs_info: "核实待补充资料",
};

async function setAgentTier(id: string, tier: string) {
  const actor = await requireRole("super_admin");
  if (tier !== "" && tier !== "blue" && tier !== "yellow" && tier !== "red")
    throw new Error("会员等级无效");
  await db.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id, ...verifiedAgent },
      data: { agentTier: tier || null },
    });
    if (!result.count) throw new Error("代理商未通过核实或已停用");
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "agent.tier",
        targetType: "user",
        targetId: id,
        detail: tier || null,
      },
    });
  });
  revalidatePath("/admin/users");
}

export default async function AdminUsersPage() {
  await requireRole("super_admin");
  const me = await currentUser();
  const myId = (me as { id?: string } | null)?.id ?? "";
  let users: {
    id: string;
    email: string | null;
    nickname: string | null;
    role: string;
    status: string;
    memberType: string | null;
    agentTier: string | null;
    verification: { status: string } | null;
  }[] = [];
  try {
    users = await db.user.findMany({
      include: { verification: { select: { status: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  } catch {
    users = [];
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台 · 用户与角色（仅 super_admin）</h1>
      <p className="mt-2 text-sm text-neutral-500">
        不能停用自己，也不能停用/降级最后一个 super_admin；改自己角色须勾选二次确认。
      </p>
      <ul className="mt-6 space-y-2">
        {users.map((u) => {
          const isSelf = u.id === myId;
          return (
            <li
              key={u.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2 text-sm"
            >
              <span className="flex-1">
                {redactIdCards(u.email)} · {redactIdCards(u.nickname) ?? ""} · {u.role} · {u.status}
                {u.memberType
                  ? ` · ${MEMBER_TYPE_LABELS[u.memberType] ?? u.memberType}`
                  : " · 未选会员类型"}
                {u.verification
                  ? ` · ${VERIFY_STATUS_LABELS[u.verification.status] ?? u.verification.status}`
                  : " · 未提交核实"}
                {isSelf ? " （我）" : ""}
              </span>
              <form
                action={async (fd: FormData) => {
                  "use server";
                  await setUserRole(
                    u.id,
                    String(fd.get("role") ?? "member"),
                    fd.get("confirmSelf") === "on",
                  );
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <select
                  name="role"
                  defaultValue={u.role}
                  className="rounded-full border px-2 py-1 text-sm"
                >
                  <option value="member">member</option>
                  <option value="agent_admin">agent_admin</option>
                  <option value="admin">admin</option>
                  <option value="super_admin">super_admin</option>
                </select>
                {isSelf && (
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" name="confirmSelf" /> 确认改自己角色
                  </label>
                )}
                <button className="rounded-full border px-3 py-1">改角色</button>
              </form>
              {u.role === "agent_admin" &&
                u.memberType === "agent" &&
                u.verification?.status === "approved" && (
                  <form
                    action={async (fd: FormData) => {
                      "use server";
                      await setAgentTier(u.id, String(fd.get("tier") ?? ""));
                    }}
                    className="flex gap-2"
                  >
                    <select
                      name="tier"
                      aria-label="代理商会员等级"
                      defaultValue={u.agentTier ?? ""}
                    >
                      <option value="">未设置</option>
                      <option value="blue">蓝V</option>
                      <option value="yellow">黄V</option>
                      <option value="red">红V</option>
                    </select>
                    <button className="rounded-full border px-3 py-1">保存等级</button>
                  </form>
                )}
              <form
                action={async () => {
                  "use server";
                  await suspendUser(u.id);
                }}
              >
                <button
                  disabled={isSelf}
                  title={isSelf ? "不能停用自己" : undefined}
                  className="rounded-full border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  停用
                </button>
              </form>
            </li>
          );
        })}
        {users.length === 0 && <li className="text-sm text-neutral-400">暂无用户</li>}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/admin" className="text-[#ff2442]">
          ← 返回后台首页
        </Link>
      </p>
    </div>
  );
}
