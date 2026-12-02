import { redactIdCards } from "@/lib/crypto-id";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import ResubmitForm from "./resubmit-form";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  pending: "正在人工核实",
  approved: "已通过核实",
  rejected: "未通过核实",
  needs_info: "需要补充资料",
};

const TYPE_LABEL: Record<string, string> = {
  merchant: "商家会员",
  creator: "达人会员",
};

/** 核实进度页。未登录时只显示通用提示（注册后跳转至此尚未登录）；登录后读本人核实记录，显示当前状态与管理员备注（note），并对 needs_info / rejected / pending / approved 均提供重新提交入口（走 resubmitVerification，只作用于会话本人）。 */
export default async function VerifyPendingPage({
  searchParams,
}: {
  searchParams?: Promise<{ ok?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const user = userId
    ? await db.user
        .findUnique({ where: { id: userId }, include: { verification: true } })
        .catch((e) => {
          console.error("[verify-pending] user query failed", e);
          return null;
        })
    : null;
  const verification = user?.verification ?? null;
  const memberType = (verification?.memberType ??
    (user?.memberType === "student" ? null : user?.memberType) ??
    null) as "merchant" | "creator" | null;

  return (
    <div className="wrap">
      <div className="form-card" style={{ maxWidth: 460, margin: "40px auto 0" }}>
        <h2>核实进度</h2>
        {params.ok === "1" && (
          <p style={{ marginTop: 12, fontSize: 14, color: "var(--red)", fontWeight: 600 }}>
            资料已重新提交，正在等待人工核实。
          </p>
        )}
        {!user || !verification ? (
          <>
            <p className="fc-sub">
              正在人工核实，一般 1–3 个工作日内完成。核实通过后即可使用商家 / 达人功能；
              如需补充资料，我们会通过你留的手机号联系你。
            </p>
            {!user ? (
              <p style={{ marginTop: 16, fontSize: 14 }}>
                <Link href="/auth/signin" style={{ color: "var(--red)", fontWeight: 600 }}>
                  去登录查看进度 →
                </Link>
              </p>
            ) : (
              <p style={{ marginTop: 16, fontSize: 14 }}>
                <Link href="/auth/signup" style={{ color: "var(--red)", fontWeight: 600 }}>
                  去提交实名核实 →
                </Link>
              </p>
            )}
          </>
        ) : (
          <>
            <p className="fc-sub" style={{ marginTop: 12 }}>
              当前状态：{STATUS_LABEL[verification.status] ?? verification.status}
              {memberType ? `（${TYPE_LABEL[memberType]}）` : ""}
            </p>
            {verification.status === "pending" && (
              <p className="fc-sub">
                正在人工核实，一般 1–3 个工作日内完成。如资料有变，可在下方重新提交。
              </p>
            )}
            {verification.status === "approved" && (
              <p className="fc-sub">
                核实已通过，可使用商家 / 达人功能。如资料有变，可在下方重新提交。
              </p>
            )}
            {verification.note && (
              <p
                style={{
                  marginTop: 12,
                  fontSize: 14,
                  background: "var(--red-light, #fff1f3)",
                  borderRadius: 12,
                  padding: "10px 12px",
                }}
              >
                审核备注：{redactIdCards(verification.note)}
              </p>
            )}
            {verification.status === "needs_info" && (
              <p style={{ marginTop: 12, fontSize: 14 }}>请按审核备注重新提交资料。</p>
            )}
            {verification.status === "rejected" && (
              <p style={{ marginTop: 12, fontSize: 14 }}>核实未通过，请按审核原因重新提交资料。</p>
            )}
            {memberType && (
              <ResubmitForm memberType={memberType} approved={verification.status === "approved"} />
            )}
          </>
        )}
        <p style={{ marginTop: 16, fontSize: 14 }}>
          <Link href="/" style={{ color: "var(--red)", fontWeight: 600 }}>
            返回首页
          </Link>
        </p>
      </div>
    </div>
  );
}
