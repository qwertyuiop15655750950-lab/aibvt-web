import { headers } from "next/headers";
import { activeApiUser } from "@/lib/api-user";
import { verifiedMember } from "@/lib/workbench-access";
import AgentQueue from "./queue";

export const dynamic = "force-dynamic";

export default async function AgentReviewPage() {
  const actor = await activeApiUser(new Request("http://localhost", { headers: await headers() }));
  if (!actor || actor.role !== "agent_admin" || !(await verifiedMember(actor, "agent"))) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p role="alert">当前账号没有代理商审核权限</p>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">代理商审核工作台</h1>
      <p>仅显示平台指派给本账号的待审申请。</p>
      <AgentQueue />
    </main>
  );
}
