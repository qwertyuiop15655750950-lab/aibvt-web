// 后台公告查询：状态/分类/关键词筛选 + 分页。
// 供 /admin/announcements 服务端页面使用；公开公告列表不走这里。
import { db } from "@/lib/db";

export const ADMIN_ANNOUNCEMENT_PAGE_SIZE = 20;

const VALID_STATUSES = ["published", "draft", "archived"] as const;
type AnnStatus = (typeof VALID_STATUSES)[number];

export type AdminAnnouncementFilter = {
  status?: string;
  categoryId?: string;
  q?: string;
  page?: number | string;
};

export type AdminAnnouncementListItem = {
  id: string;
  title: string;
  summary: string;
  source: string;
  sourceUrl: string;
  status: string;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  isSample: boolean;
  createdAt: Date;
};

export async function listAdminAnnouncements(filter: AdminAnnouncementFilter): Promise<{
  items: AdminAnnouncementListItem[];
  total: number;
  page: number;
  totalPages: number;
  perPage: number;
}> {
  const status: AnnStatus | undefined = VALID_STATUSES.includes(filter.status as AnnStatus)
    ? (filter.status as AnnStatus)
    : undefined;
  const categoryId = filter.categoryId?.trim() || undefined;
  const q = filter.q?.trim() || undefined;
  const where = {
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
  };
  const total = await db.announcement.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_ANNOUNCEMENT_PAGE_SIZE));
  let page = Math.floor(Number(filter.page)) || 1;
  // 页码越界（<1、>总页数、非数字）回到第 1 页；小数先向下取整（?page=1.5 按第 1 页）。
  if (!Number.isFinite(page) || page < 1 || page > totalPages) page = 1;
  const items = await db.announcement.findMany({
    where,
    // id 作第二排序键：同一 createdAt 下顺序确定，翻页不重叠、不丢条。
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { category: { select: { id: true, name: true } } },
    skip: (page - 1) * ADMIN_ANNOUNCEMENT_PAGE_SIZE,
    take: ADMIN_ANNOUNCEMENT_PAGE_SIZE,
  });
  return { items, total, page, totalPages, perPage: ADMIN_ANNOUNCEMENT_PAGE_SIZE };
}

// 分类下拉只列 scope=announcement 的分类（课程分类不出现）。
export async function listAnnouncementCategories(): Promise<{ id: string; name: string }[]> {
  return db.category.findMany({
    where: { scope: "announcement" },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
}
