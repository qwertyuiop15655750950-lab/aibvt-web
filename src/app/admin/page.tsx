import Link from "next/link";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  let pending = 0,
    drafts = 0,
    verifications = 0;
  let published = { announcements: 0, courses: 0, influencers: 0, jobs: 0, recruits: 0 };
  let loadError = false;
  try {
    const counts = await Promise.all([
      db.application.count({ where: { status: "pending" } }),
      db.announcement.count({ where: { status: "draft" } }),
      db.verification.count({ where: { status: "pending" } }),
      db.announcement.count({ where: { status: "published" } }),
      db.course.count({ where: { status: "published" } }),
      db.influencer.count({ where: { status: "published", amateur: false } }),
      db.job.count({ where: { status: "published" } }),
      db.recruit.count({ where: { status: { in: ["open", "closing_soon"] } } }),
    ]);
    [pending, drafts, verifications] = counts;
    published = {
      announcements: counts[3],
      courses: counts[4],
      influencers: counts[5],
      jobs: counts[6],
      recruits: counts[7],
    };
  } catch {
    loadError = true;
  }
  return (
    <div>
      <h1 className="text-2xl font-bold">后台首页</h1>
      {loadError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          数据库连接失败，下面的数量不是实时值。请先恢复数据库连接，再处理小程序提交的数据。
        </p>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/admin/applications?status=pending"
          className="rounded-2xl border p-4 hover:border-[#ff2442]"
        >
          <p className="text-sm text-neutral-500">待审报名</p>
          <p className="mt-1 text-3xl font-bold">{pending}</p>
          <p className="mt-1 text-xs text-[#ff2442]">去审核 →</p>
        </Link>
        <div className="rounded-2xl border p-4">
          <p className="text-sm text-neutral-500">公告草稿</p>
          <p className="mt-1 text-3xl font-bold">{drafts}</p>
        </div>
        <Link href="/admin/verifications" className="rounded-2xl border p-4 hover:border-[#ff2442]">
          <p className="text-sm text-neutral-500">待人工核实</p>
          <p className="mt-1 text-3xl font-bold">{verifications}</p>
          <p className="mt-1 text-xs text-[#ff2442]">去核实 →</p>
        </Link>
      </div>
      <h2 className="mt-8 text-lg font-semibold">小程序同步内容</h2>
      <p className="mt-1 text-sm text-neutral-500">
        以下均来自小程序公开接口正在读取的同一数据库；后台发布或下架后，无需在小程序重复录入。
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["公告", published.announcements, "/admin/announcements"],
          ["课程", published.courses, "/admin/courses"],
          ["达人", published.influencers, "/admin/influencers"],
          ["招聘", published.jobs, "/admin/jobs"],
          ["招募", published.recruits, "/admin/recruits"],
        ].map(([label, count, href]) => (
          <Link
            key={String(label)}
            href={String(href)}
            className="rounded-xl border p-3 hover:border-[#ff2442]"
          >
            <p className="text-sm text-neutral-500">已上线{label}</p>
            <p className="mt-1 text-2xl font-bold">{count}</p>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-sm text-neutral-500">
        写操作全部记 AuditLog；发布示例条目会被拦截，须由正式内容替换。
      </p>
    </div>
  );
}
