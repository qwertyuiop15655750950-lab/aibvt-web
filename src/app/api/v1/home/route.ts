import type { Influencer, Job, Recruit } from "@prisma/client";
import { jsonResponse, ok, fail, ApiErrorCode, publicJson } from "@/lib/api-response";
import { db } from "@/lib/db";
import { getHomeSections } from "@/lib/home";
import { getHotNotesRanked } from "@/lib/hot-notes";
import { influencerItem, jobItem, recruitItem } from "@/lib/public-api";

export const dynamic = "force-dynamic";

// 小程序首页：一次返回与网页首页同构的板块数据。
export async function GET() {
  const s = await getHomeSections(
    db as never,
    async () => (await getHotNotesRanked({ pageSize: 5 })).items,
  ).catch(() => null);
  if (!s) return jsonResponse(fail("后台数据连接失败，请稍后重试", ApiErrorCode.INTERNAL), 503);
  const announcements = (
    s.announcements as {
      id: string;
      title: string;
      source: string;
      publishedAt: Date;
      isSample: boolean;
      category?: { name: string } | null;
    }[]
  ).map((a) => ({
    id: a.id,
    title: a.title,
    source: a.source,
    publishedAt: a.publishedAt,
    isSample: a.isSample,
    categoryName: a.category?.name ?? "公告",
  }));
  const categories = (
    s.categories as { id: string; name: string; _count: { courses: number } }[]
  ).map((c) => ({ id: c.id, name: c.name, courses: c._count.courses }));
  return publicJson(
    ok({
      ...s,
      announcements,
      categories,
      influencers: (s.influencers as Influencer[]).map(influencerItem),
      jobs: (s.jobs as Job[]).map(jobItem),
      recruits: (s.recruits as Recruit[]).map(recruitItem),
    }),
  );
}
