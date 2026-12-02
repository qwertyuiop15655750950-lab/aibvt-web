import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { contractView } from "@/lib/creator-contracts";
import { CONTRACT_STATUS_LABEL, CONTRACT_TITLE } from "@/lib/creator-contract-template";
import { ContractEvidence, ContractIdentity } from "@/components/creator-contract-detail";
import SignForm from "./sign-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "我的协议", robots: { index: false, follow: false } };

export default async function MyContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const session = await currentUser();
  const userId = (session as { id?: string } | null)?.id;
  if (
    !userId ||
    !(await db.user.findFirst({ where: { id: userId, status: "active" }, select: { id: true } }))
  )
    redirect("/auth/signin");
  const { id } = await searchParams;
  const items = await db.creatorContract.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, status: true, createdAt: true },
  });
  const row = items.length
    ? await db.creatorContract.findFirst({
        where: { userId, id: typeof id === "string" && id ? id : items[0].id },
      })
    : null;
  const contract = row && contractView(row);
  return (
    <div className="wrap">
      <div className="page-head">
        <h1>我的协议</h1>
        <p>查看达人入驻协议与签署存证。</p>
      </div>
      <div className="form-card mx-auto my-6 max-w-2xl">
        {!items.length && (
          <p>
            暂无协议。达人实名认证与入驻申请通过后，可在此签署。
            <br />
            <Link className="text-[#bf0029]" href="/auth/verify-pending">
              查看实名认证 →
            </Link>{" "}
            ·{" "}
            <Link className="text-[#bf0029]" href="/apply">
              申请成为达人 →
            </Link>
          </p>
        )}
        {items.length > 0 && (
          <nav aria-label="协议记录" className="mb-4 flex flex-wrap gap-2">
            {items.map((item) => (
              <Link
                className="rounded border px-3 py-2 text-sm aria-[current=page]:border-[#bf0029]"
                key={item.id}
                aria-current={item.id === contract?.id ? "page" : undefined}
                href={`/my-contracts?id=${item.id}`}
              >
                {CONTRACT_STATUS_LABEL[item.status]} ·{" "}
                {item.createdAt.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}
              </Link>
            ))}
          </nav>
        )}
        {id && !contract && <p>未找到该协议。</p>}
        {contract && (
          <>
            <h2>{CONTRACT_TITLE}</h2>
            <ContractIdentity contract={contract} />
            {contract.status === "PENDING" ? (
              <SignForm
                key={contract.id}
                id={contract.id}
                version={contract.templateVersion}
                content={contract.contentSnapshot}
              />
            ) : (
              <ContractEvidence contract={contract} />
            )}
          </>
        )}
        <Link href="/my-applications" className="mt-4 inline-block text-sm text-[#bf0029]">
          查看我的申请
        </Link>
      </div>
    </div>
  );
}
