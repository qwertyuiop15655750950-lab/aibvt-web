import { getActiveCarouselSlides } from "./carousel";
import { publicInfluencerWhere } from "./creator-eligibility";

interface HomeDb {
  announcement: { findMany: (args: Record<string, unknown>) => Promise<unknown[]> };
  category: { findMany: (args: Record<string, unknown>) => Promise<unknown[]> };
  influencer: {
    findMany: (args: Record<string, unknown>) => Promise<unknown[]>;
    count: (args: Record<string, unknown>) => Promise<number>;
    groupBy: (args: Record<string, unknown>) => Promise<unknown[]>;
  };
  job: { findMany: (args: Record<string, unknown>) => Promise<unknown[]> };
  recruit: { findMany: (args: Record<string, unknown>) => Promise<unknown[]> };
  carouselSlide?: { findMany: (args: Record<string, unknown>) => Promise<unknown[]> };
}

// 首页结构：Hero、公告 tabs、培训课程、招聘公告、达人招募、
// 人气达人、爆文笔记、成为达人三步走 + CTA。招聘、招募首页各取 6 个（两行）；爆文笔记取前 5 名。
export async function getHomeSections(db: HomeDb, getHotNotes?: () => Promise<unknown[]>) {
  // 设计稿首页“人气达人”为固定 6 位（多赛道混合），按此顺序展示。
  // 不要改成“最新 8 位”——种子创建时间扎堆时全是同一赛道（曾全是小红书·生活）。
  const FEATURED_INFLUENCER_NAMES = [
    "绘梨小日记（招美甲师）",
    "三好熊熊",
    "开局一只猫",
    "大冤种的收纳大法",
    "丸纸",
    "语菲初彩美甲：佳佳老师",
  ];
  const [
    allAnnouncements,
    categories,
    influencers,
    jobs,
    recruits,
    hotNotes,
    influencerTotal,
    influencerByPlatform,
    carouselSlides,
  ] = await Promise.all([
    // 公告只查一次（已发布、置顶优先），再在内存按分类拆：全部取前 4、新闻/政策各取前 3，
    // 与原三条查询语义等价（公告为编辑部量级，全量拉取可控）——2026-11-17 审查建议合并。
    db.announcement.findMany({
      where: { status: "published" },
      orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
      include: { category: { select: { name: true } } },
    }),
    db.category.findMany({
      where: { scope: "course" },
      orderBy: { sort: "asc" },
      include: { _count: { select: { courses: { where: { status: "published" } } } } },
    }),
    db.influencer
      .findMany({ where: { ...publicInfluencerWhere, name: { in: FEATURED_INFLUENCER_NAMES } } })
      .then((rows) => {
        const order = new Map(FEATURED_INFLUENCER_NAMES.map((n, i) => [n, i]));
        return (rows as { name: string }[]).sort(
          (a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99),
        );
      }),
    db.job.findMany({ where: { status: "published" }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.recruit.findMany({
      where: { status: { in: ["open", "closing_soon"] } },
      orderBy: { eventAt: "asc" },
      take: 6,
    }),
    getHotNotes ? getHotNotes() : Promise.resolve([]),
    db.influencer.count({ where: publicInfluencerWhere }),
    db.influencer.groupBy({ by: ["platform"], where: publicInfluencerWhere, _count: true }),
    db.carouselSlide ? getActiveCarouselSlides(db as never) : Promise.resolve([]),
  ]);
  const annRows = allAnnouncements as { category?: { name: string } | null }[];
  const announcements = annRows.slice(0, 4);
  const newsAnnouncements = annRows.filter((a) => a.category?.name === "新闻公告").slice(0, 3);
  const policyAnnouncements = annRows.filter((a) => a.category?.name === "最新政策").slice(0, 3);
  const platformCount: Record<string, number> = {};
  for (const row of influencerByPlatform as { platform: string; _count: number }[]) {
    platformCount[row.platform] = row._count;
  }
  return {
    announcements,
    newsAnnouncements,
    policyAnnouncements,
    categories,
    influencers,
    jobs,
    recruits,
    hotNotes,
    influencerTotal,
    influencerDy: platformCount["douyin"] ?? 0,
    influencerXhs: platformCount["xiaohongshu"] ?? 0,
    carouselSlides,
  };
}
