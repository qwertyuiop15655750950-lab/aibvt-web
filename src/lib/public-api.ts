// 三端公开读取服务层（Web / 小程序 / App 共用）。
// 业务规则在此死锁：达人恒 amateur=false + status=published，绝不接受 query 参数绕过。
import type { Influencer, Job, Prisma, Recruit } from "@prisma/client";
import { db } from "./db";
import { publicInfluencerWhere } from "./creator-eligibility";
import { getHotNotesRanked, isPlatform, isTrack, type HotNoteRankedRow } from "./hot-notes";
import { canApply } from "./recruit";
import { publicInfluencerText } from "./influencer-view";

export type PageResult<T> = { items: T[]; total: number; page: number; pageSize: number };

function clampPage(page?: number, pageSize?: number): { page: number; pageSize: number } {
  const ps = Number.isFinite(pageSize) ? Math.min(Math.max(Math.trunc(pageSize!), 1), 100) : 20;
  const p = Number.isFinite(page) ? Math.min(Math.max(Math.trunc(page!), 1), 1_000_000) : 1;
  return { page: p, pageSize: ps };
}

export type InfluencerItem = {
  id: string;
  name: string;
  platform: string;
  track: string;
  city: string | null;
  followerText: string | null;
  fansCount: number | null;
  tier: import("./influencer-tier").TierId | null;
  workTitle: string | null;
  workUrl: string | null;
  isDirectLink: boolean;
  tags: string[];
};

export async function listInfluencers(
  opts: {
    track?: string;
    platform?: string;
    city?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PageResult<InfluencerItem>> {
  const { page, pageSize } = clampPage(opts.page, opts.pageSize);
  const where: Prisma.InfluencerWhereInput = { ...publicInfluencerWhere };
  if (opts.track && isTrack(opts.track)) where.track = opts.track;
  if (opts.platform && isPlatform(opts.platform)) where.platform = opts.platform;
  const city = opts.city?.trim().slice(0, 50);
  if (city) where.city = { contains: city };
  const q = opts.q?.trim().slice(0, 50);
  if (q)
    where.AND = [
      { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q } }] },
    ];
  const [rows, total] = await Promise.all([
    db.influencer.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.influencer.count({ where }),
  ]);
  return { items: rows.map(influencerItem), total, page, pageSize };
}

export function influencerItem(r: Influencer): InfluencerItem {
  return {
    id: r.id,
    ...publicInfluencerText(r),
    platform: r.platform,
    track: r.track,
    workUrl: r.isDirectLink ? r.workUrl : null,
    isDirectLink: r.isDirectLink,
    tags: r.tags,
  };
}

export async function getInfluencer(id: string) {
  const row = await db.influencer.findFirst({ where: { id, ...publicInfluencerWhere } });
  return row && influencerItem(row);
}

export async function listHotNotes(
  opts: { track?: string; platform?: string; page?: number; pageSize?: number } = {},
): Promise<PageResult<HotNoteRankedRow>> {
  const { page, pageSize } = clampPage(opts.page, opts.pageSize);
  const r = await getHotNotesRanked({ track: opts.track, platform: opts.platform, page, pageSize });
  return { items: r.items, total: r.total, page, pageSize };
}

export type RecruitItem = {
  id: string;
  title: string;
  city: string;
  place: string;
  eventAt: Date;
  content: string;
  needCamera: number;
  gotCamera: number;
  needLive: number;
  gotLive: number;
  needNote: number;
  gotNote: number;
  needAmateur: number;
  gotAmateur: number;
  feePerPerson: number | null;
  status: string;
  canApply: boolean;
  publishedAt: Date | null;
};

export async function listRecruits(
  opts: { page?: number; pageSize?: number } = {},
): Promise<PageResult<RecruitItem>> {
  const { page, pageSize } = clampPage(opts.page, opts.pageSize);
  const where: Prisma.RecruitWhereInput = {};
  const [rows, total] = await Promise.all([
    db.recruit.findMany({
      where,
      orderBy: { eventAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.recruit.count({ where }),
  ]);
  return { items: rows.map(recruitItem), total, page, pageSize };
}

export function recruitItem(r: Recruit): RecruitItem {
  const available = canApply(r);
  return {
    id: r.id,
    title: r.title,
    city: r.city,
    place: r.place,
    eventAt: r.eventAt,
    content: r.content,
    needCamera: r.needCamera,
    gotCamera: r.gotCamera,
    needLive: r.needLive,
    gotLive: r.gotLive,
    needNote: r.needNote,
    gotNote: r.gotNote,
    needAmateur: r.needAmateur,
    gotAmateur: r.gotAmateur,
    feePerPerson: r.feePerPerson,
    status: available ? r.status : "full",
    canApply: available,
    publishedAt: r.publishedAt,
  };
}

export async function getRecruit(id: string) {
  const row = await db.recruit.findUnique({ where: { id } });
  return row && recruitItem(row);
}

export type JobItem = {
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
  publishedAt: Date | null;
};

export async function listJobs(
  opts: { page?: number; pageSize?: number } = {},
): Promise<PageResult<JobItem>> {
  const { page, pageSize } = clampPage(opts.page, opts.pageSize);
  const where: Prisma.JobWhereInput = { status: "published" };
  const [rows, total] = await Promise.all([
    db.job.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.job.count({ where }),
  ]);
  return { items: rows.map(jobItem), total, page, pageSize };
}

export function jobItem(r: Job): JobItem {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    headcount: r.headcount,
    location: r.location,
    jobType: r.jobType,
    experience: r.experience,
    hourlyPay: r.hourlyPay,
    monthlyPay: r.monthlyPay,
    requirements: r.requirements,
    applyMethod: r.applyMethod,
    publishedAt: r.publishedAt,
  };
}

export async function getJob(id: string) {
  const row = await db.job.findFirst({ where: { id, status: "published" } });
  return row && jobItem(row);
}
