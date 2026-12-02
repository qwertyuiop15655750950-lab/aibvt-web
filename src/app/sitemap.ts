import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: new Date() },
    { url: `${SITE_URL}/announcements`, lastModified: new Date() },
    { url: `${SITE_URL}/courses`, lastModified: new Date() },
    { url: `${SITE_URL}/creators`, lastModified: new Date() },
    { url: `${SITE_URL}/influencers`, lastModified: new Date() },
    { url: `${SITE_URL}/jobs`, lastModified: new Date() },
    { url: `${SITE_URL}/recruits`, lastModified: new Date() },
    { url: `${SITE_URL}/apply`, lastModified: new Date() },
    { url: `${SITE_URL}/apply/takedown`, lastModified: new Date() },
  ];
  try {
    const [anns, courses, recruits] = await Promise.all([
      db.announcement.findMany({
        where: { status: "published" },
        select: { id: true, updatedAt: true },
      }),
      db.course.findMany({ where: { status: "published" }, select: { id: true, updatedAt: true } }),
      db.recruit.findMany({ select: { id: true, createdAt: true } }),
    ]);
    for (const a of anns)
      base.push({ url: `${SITE_URL}/announcements/${a.id}`, lastModified: a.updatedAt });
    for (const c of courses)
      base.push({ url: `${SITE_URL}/courses/${c.id}`, lastModified: c.updatedAt });
    for (const r of recruits)
      base.push({ url: `${SITE_URL}/recruits/${r.id}`, lastModified: r.createdAt });
  } catch {
    /* 数据库未就绪时只返回基础路由 */
  }
  return base;
}
