import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { pageMeta } from "@/lib/seo";
import PageHero from "@/components/page-hero";

export const revalidate = 3600;

export async function generateMetadata() {
  return pageMeta({
    title: "招聘公告",
    description: "红薯商书院招聘公告：运营岗、内容岗、校园岗。",
    path: "/jobs",
  });
}

const CAT = { yunying: "运营岗", neirong: "内容岗", xiaoyuan: "校园岗" } as Record<string, string>;

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const sp = await searchParams;
  let items: {
    id: string;
    title: string;
    category: string;
    headcount: number;
    location: string;
    jobType: string;
    experience: string;
    hourlyPay: number | null;
    monthlyPay: number | null;
    requirements: string;
    applyMethod: string;
    isSample: boolean;
  }[] = [];
  try {
    items = await db.job.findMany({
      where: { status: "published", ...(sp.category ? { category: sp.category as never } : {}) },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  } catch {
    items = [];
  }
  items = publicContent(items);
  const chipHref = (cat?: string) => (cat ? `/jobs?category=${cat}` : "/jobs");
  return (
    <div className="wrap">
      <PageHero
        title="招聘公告"
        subLines={[
          "运营岗 / 内容岗 / 校园岗。",
          "本站招聘不写薪资数字。",
          "看到合适的岗位，直接按要求投递。",
        ]}
        sticker={{ src: "/stickers/jobs.png" }}
      />
      <div className="chips">
        <Link href={chipHref()} className={`chip${!sp.category ? " active" : ""}`}>
          全部岗位
        </Link>
        {Object.entries(CAT).map(([key, label]) => (
          <Link
            key={key}
            href={chipHref(key)}
            className={`chip${sp.category === key ? " active" : ""}`}
          >
            {label}
          </Link>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        {items.map((j) => (
          <div key={j.id} className="job">
            <span className="tag">{CAT[j.category] ?? j.category}</span>
            <span>
              <h2>
                {j.isSample ? "" : ""}
                {j.title}
              </h2>
              {(j.location || j.jobType || j.experience) && (
                <p>{[j.location, j.jobType, j.experience].filter(Boolean).join(" · ")}</p>
              )}
              {(j.hourlyPay != null || j.monthlyPay != null) && (
                <p className="job-payline">
                  {[
                    j.hourlyPay != null ? `${j.hourlyPay} 元/小时` : null,
                    j.monthlyPay != null ? `月薪 ${j.monthlyPay} 元` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <p style={{ whiteSpace: "pre-wrap" }}>{j.requirements}</p>
              <p>投递方式：{j.applyMethod}</p>
            </span>
            <span className="ext">{j.isSample ? "示例岗位" : `招 ${j.headcount} 人`}</span>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
      </div>
      <p style={{ fontSize: 13, color: "var(--gray-2)", marginTop: 16 }}>
        示例条目不带投递链接；正式岗位发布时会写明岗位要求与投递方式。在校大学生想先做达人，可到
        <Link href="/influencers" style={{ color: "var(--red)", fontWeight: 600 }}>
          达人库
        </Link>
        提交达人申请。
      </p>
    </div>
  );
}
