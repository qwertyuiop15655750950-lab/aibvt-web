import Link from "next/link";
import { redirect } from "next/navigation";
import { ContractEvidence, ContractIdentity } from "@/components/creator-contract-detail";
import { requireRole } from "@/lib/auth";
import {
  getAdminContract,
  listAdminContracts,
  voidAndRequestResign,
} from "@/lib/creator-contracts";
import { CONTRACT_STATUS_LABEL, CONTRACT_TITLE } from "@/lib/creator-contract-template";

export const dynamic = "force-dynamic";

async function voidContract(form: FormData) {
  "use server";
  const actor = await requireRole("admin");
  const id = String(form.get("id") || "");
  const next = /^[a-z0-9]{1,40}$/.test(id) ? await voidAndRequestResign(id, actor.id) : null;
  redirect(
    next
      ? `/admin/creator-contracts?id=${next.id}&resigned=1`
      : "/admin/creator-contracts?conflict=1",
  );
}

export default async function CreatorContractsAdmin({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string; resigned?: string; conflict?: string }>;
}) {
  await requireRole("admin");
  const { id, q, resigned, conflict } = await searchParams;
  const [items, detail] = await Promise.all([
    listAdminContracts(q),
    typeof id === "string" && id ? getAdminContract(id) : null,
  ]);
  return (
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">电子协议存证</h2>
      <form className="flex flex-wrap items-center gap-2" method="get">
        <label htmlFor="creator-contract-search">达人检索</label>
        <input
          className="rounded border px-3 py-2"
          name="q"
          id="creator-contract-search"
          defaultValue={q}
          maxLength={100}
          placeholder="实名 / 账号名称 / 用户 ID"
        />
        <button className="rounded border px-3 py-2" type="submit">
          检索
        </button>
      </form>
      {resigned && <p role="status">原协议已作废，已生成待签协议。在学生重新签署前不可报名。</p>}
      {conflict && <p role="alert">协议不存在或已作废，请重新选择。</p>}
      {!items.length && <p className="text-sm text-neutral-500">暂无匹配协议。</p>}
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id} className="py-2 text-sm">
            <Link
              className="text-[#bf0029] underline"
              aria-current={id === item.id ? "page" : undefined}
              href={`/admin/creator-contracts?${new URLSearchParams({ ...(q ? { q } : {}), id: item.id })}`}
            >
              {item.accountName || "未填写账号名"} · {item.realName} ·{" "}
              {CONTRACT_STATUS_LABEL[item.status]} · {item.templateVersion}
              {item.signedAt &&
                ` · ${item.signedAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}`}
            </Link>
          </li>
        ))}
      </ul>
      {id && !detail && <p role="alert">未找到该协议。</p>}
      {detail && (
        <article className="rounded-md border bg-[#fbfaf7] p-4">
          <h3 className="font-semibold">
            {CONTRACT_TITLE} · {detail.accountName}
          </h3>
          <ContractIdentity contract={detail} />
          <ContractEvidence contract={detail} />
          {detail.clientMeta && (
            <details className="my-3 text-sm">
              <summary>签署客户端存证</summary>
              <pre className="whitespace-pre-wrap break-all">
                {JSON.stringify(detail.clientMeta, null, 2)}
              </pre>
            </details>
          )}
          {detail.status !== "VOIDED" && (
            <form action={voidContract}>
              <input type="hidden" name="id" value={detail.id} />
              <button
                type="submit"
                className="rounded border border-[#bf0029] px-4 py-2 text-sm text-[#bf0029]"
              >
                作废并要求重签
              </button>
            </form>
          )}
        </article>
      )}
    </section>
  );
}
