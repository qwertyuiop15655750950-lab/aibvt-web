import { redactIdCards } from "@/lib/crypto-id";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { TRACK_LABEL } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return pageMeta({
    title: "我的申请",
    description: "查看我提交的达人申请进度。",
    path: "/my-applications",
  });
}

const STATUS_LABEL: Record<string, string> = {
  pending: "待审核",
  approved: "已通过",
  rejected: "已拒绝",
  needs_info: "待补充信息",
};

export default async function MyApplicationsPage() {
  const user = await currentUser();
  const userId = (user as { id?: string } | null)?.id;
  if (!userId) redirect("/auth/signin");
  let items: {
    id: string;
    city: string;
    track: string;
    contact: string;
    email: string | null;
    accountName: string | null;
    status: string;
    reviewNote: string | null;
    createdAt: Date;
    recruit: { title: string } | null;
  }[] = [];
  try {
    items = await db.application.findMany({
      where: { userId },
      include: { recruit: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  } catch {
    items = [];
  }
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>我的申请</h2>
        <p>注册后按同一邮箱自动关联此前游客提交的申请。</p>
        <Link href="/my-contracts" className="text-[#bf0029]">
          我的协议 →
        </Link>
      </div>
      <div className="notice-list" style={{ marginTop: 18 }}>
        {items.map((a) => (
          <div key={a.id} className="notice">
            <span className="tag gray">{STATUS_LABEL[a.status] ?? a.status}</span>
            <span>
              <span className="n-title">
                {redactIdCards(a.accountName) ?? "未填账号名"} · {redactIdCards(a.city)} ·{" "}
                {TRACK_LABEL[a.track] ?? a.track}
              </span>
              {a.recruit && (
                <span
                  style={{ display: "block", fontSize: 13, color: "var(--gray)", marginTop: 2 }}
                >
                  参加招募：{redactIdCards(a.recruit.title)}
                </span>
              )}
              {a.reviewNote && (
                <span
                  style={{ display: "block", fontSize: 13, color: "var(--gray)", marginTop: 2 }}
                >
                  审核说明：{redactIdCards(a.reviewNote)}
                </span>
              )}
            </span>
            <span className="n-src">{a.createdAt.toLocaleString("zh-CN")}</span>
          </div>
        ))}
        {items.length === 0 && (
          <p className="text-sm text-neutral-500">
            暂无申请。
            <Link href="/apply" style={{ color: "var(--red)" }}>
              去申请成为达人 →
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
