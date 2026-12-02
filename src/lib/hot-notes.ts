// 爆文笔记排行榜（2026-11-10）：原“博主”版块改为爆文笔记，收录达人库达人的火爆笔记。
// 排名 = 点赞 + 评论 + 转发 + 收藏；100 条、20 条翻页；前三红字详情、第四起只看标题。
// 100 条为拟真内容（2026-11-10 用户定，暂时生成虚拟），正式上线前须换真实笔记数据。
import { db } from "./db";

export const HOT_NOTES_PAGE_SIZE = 20;

export type HotNoteMetrics = { likes: number; comments: number; shares: number; favorites: number };

export function hotScore(n: HotNoteMetrics): number {
  return n.likes + n.comments + n.shares + n.favorites;
}

export function rankNotes<T extends HotNoteMetrics & { id: string }>(
  notes: T[],
): (T & { rank: number; score: number })[] {
  return [...notes]
    .sort((a, b) => hotScore(b) - hotScore(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((n, i) => ({ ...n, rank: i + 1, score: hotScore(n) }));
}

type SeedInfluencer = {
  name: string;
  platform: "douyin" | "xiaohongshu";
  track: "meiye" | "meizhuang" | "lvyou" | "shenghuo";
};

const TRACKS = ["meiye", "meizhuang", "lvyou", "shenghuo"] as const;

const TITLES: Record<(typeof TRACKS)[number], { stems: string[]; tails: string[]; bio: string }> = {
  meiye: {
    stems: [
      "无锡这家美容院我去了3次",
      "美发店避坑指南",
      "新手做美甲前必看",
      "美容仪到底值不值得买",
      "理发师不会告诉你的5件事",
    ],
    tails: [
      "｜真实体验分享",
      "｜保姆级攻略",
      "｜新手必看",
      "｜花了3000块的教训",
      "｜本地生活实测",
      "｜附门店地址",
    ],
    bio: "无锡本地美业探店达人，专注美容美发真实体验。",
  },
  meizhuang: {
    stems: [
      "黄皮亲妈口红试色",
      "平价粉底液测评",
      "新手化妆第一课",
      "秋冬眼影画法",
      "卸妆不对等于白护肤",
    ],
    tails: [
      "｜素人实测",
      "｜保姆级教程",
      "｜学生党必看",
      "｜百元内搞定",
      "｜真实上脸效果",
      "｜新手闭眼入",
    ],
    bio: "美妆测评博主，只分享真实上脸效果。",
  },
  lvyou: {
    stems: [
      "无锡一日游路线",
      "苏州平江路Citywalk",
      "周末去哪儿人少景美",
      "常州恐龙园游玩攻略",
      "江南古镇拍照指南",
    ],
    tails: [
      "｜保姆级路线",
      "｜附详细地图",
      "｜本地人带路",
      "｜人均100玩一天",
      "｜出片率超高",
      "｜周末就出发",
    ],
    bio: "本地旅行达人，专注江浙沪小众路线。",
  },
  shenghuo: {
    stems: [
      "大学生宿舍收纳",
      "10块钱搞定一周早餐",
      "校园周边美食合集",
      "开学必买好物清单",
      "宿舍追剧神器分享",
    ],
    tails: ["｜学生党必看", "｜亲测好用", "｜平价不踩雷", "｜新手必看", "｜真实分享", "｜宿舍必备"],
    bio: "校园生活博主，分享学生党好物与日常。",
  },
};

export type HotNoteSeed = {
  id: string;
  title: string;
  creatorName: string;
  creatorBio: string;
  platform: "douyin" | "xiaohongshu";
  track: (typeof TRACKS)[number];
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
};

// 确定性生成 100 条：作者取达人库前 100 位，赛道跟作者走（笔记赛道 = 作者赛道）；
// 每赛道内按序取 5 词干 × 6 词尾组合标题（30 种以内不重）；
// 热度严格递减（第 i 条合计 200000 - i*1730）。
export function buildHotNoteSeeds(influencers: SeedInfluencer[]): HotNoteSeed[] {
  const notes: HotNoteSeed[] = [];
  const perTrack: Record<string, number> = {};
  for (let i = 0; i < 100; i++) {
    const creator = influencers[i % influencers.length];
    const track = creator.track;
    const k = perTrack[track] ?? 0;
    perTrack[track] = k + 1;
    const { stems, tails, bio } = TITLES[track];
    const title = stems[k % 5] + tails[Math.floor(k / 5)];
    const total = 200000 - i * 1730;
    const likes = Math.round(total * 0.62);
    const comments = Math.round(total * 0.08);
    const shares = Math.round(total * 0.12);
    const favorites = total - likes - comments - shares;
    notes.push({
      id: `sample-hotnote-${i + 1}`,
      title,
      creatorName: creator.name,
      creatorBio: bio,
      platform: creator.platform,
      track,
      likes,
      comments,
      shares,
      favorites,
    });
  }
  return notes;
}

// ---- 排序下推（2026-11-18 接手）：废除全量拉取到 Node 内存再排序，改为 DB 级 score DESC, id ASC 分页。
// score 是数据库生成列（见 20261118150000_multi_tenant_auth/migration.sql），不在 schema.prisma 声明，
// 因此用类型安全的 $queryRawUnsafe 查询；所有用户输入经占位符绑定，枚举经 isTrack/isPlatform 收窄，无注入、无 as never。

export function isTrack(s: string): s is "meiye" | "meizhuang" | "lvyou" | "shenghuo" {
  return s === "meiye" || s === "meizhuang" || s === "lvyou" || s === "shenghuo";
}

export function isPlatform(s: string): s is "douyin" | "xiaohongshu" | "shipinhao" {
  return s === "douyin" || s === "xiaohongshu" || s === "shipinhao";
}

export type HotNoteRankedRow = {
  id: string;
  title: string;
  creatorName: string;
  creatorBio: string | null;
  platform: string;
  track: string;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  noteUrl: string | null;
  status: string;
  isSample: boolean;
  createdAt: Date;
  score: number;
  rank: number;
};

const clampPageSize = (n: number | undefined, fallback: number) =>
  Math.min(Math.max(Math.trunc(n ?? fallback), 1), 100);
const clampPage = (n: number | undefined) => Math.max(Math.trunc(n ?? 1), 1);

/** 数据库级爆文榜分页：status='published' 且按 score DESC, id ASC，返回名次。 */
export async function getHotNotesRanked(
  opts: { track?: string; platform?: string; page?: number; pageSize?: number } = {},
): Promise<{ items: HotNoteRankedRow[]; total: number }> {
  const pageSize = clampPageSize(opts.pageSize, HOT_NOTES_PAGE_SIZE);
  const page = clampPage(opts.page);
  const conds: string[] = [`"status" = 'published'`];
  const params: string[] = [];
  if (opts.track && isTrack(opts.track)) {
    params.push(opts.track);
    conds.push(`"track" = $${params.length}::"Track"`);
  }
  if (opts.platform && isPlatform(opts.platform)) {
    params.push(opts.platform);
    conds.push(`"platform" = $${params.length}::"Platform"`);
  }
  const whereSql = conds.join(" AND ");
  const counted = await db.$queryRawUnsafe<{ count: number }[]>(
    `SELECT count(*)::int AS count FROM "HotNote" WHERE ${whereSql}`,
    ...params,
  );
  const total = Number(counted[0]?.count ?? 0);
  const offset = (page - 1) * pageSize;
  const rows = await db.$queryRawUnsafe<HotNoteRankedRow[]>(
    `SELECT "id","title","creatorName","creatorBio","platform","track","likes","comments","shares","favorites","noteUrl","status","isSample","createdAt","score"
     FROM "HotNote" WHERE ${whereSql}
     ORDER BY "score" DESC, "id" ASC
     LIMIT ${pageSize} OFFSET ${offset}`,
    ...params,
  );
  const items = rows.map((r, i) => ({ ...r, rank: offset + i + 1 }));
  return { items, total };
}
