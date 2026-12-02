import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { db } from "../src/lib/db";
import type { Prisma, PrismaClient } from "@prisma/client";

const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1);
const platform = z.enum(["douyin", "xiaohongshu", "shipinhao"]);
const track = z.enum(["meiye", "meizhuang", "lvyou", "shenghuo"]);
const status = z.enum(["draft", "published", "archived"]);
const nonnegative = z.number().int().nonnegative();
const optionalText = z.string().nullable().optional();

const input = z
  .object({
    categories: z
      .array(
        z
          .object({
            id,
            name: text,
            scope: z.enum(["course", "announcement"]),
            sort: nonnegative.optional(),
            parentId: optionalText,
          })
          .strict(),
      )
      .default([]),
    courses: z
      .array(
        z
          .object({
            id,
            title: text,
            summary: text,
            categoryId: text,
            difficulty: z.enum(["beginner", "intermediate", "advanced"]).optional(),
            teacher: optionalText,
            coverUrl: optionalText,
            sourceUrl: optionalText,
            videoUrl: optionalText,
            durationMin: nonnegative.nullable().optional(),
            source: z.enum(["owned", "external", "licensed"]).optional(),
            status: status.optional(),
          })
          .strict(),
      )
      .default([]),
    influencers: z
      .array(
        z
          .object({
            id,
            name: text,
            platform,
            track,
            city: optionalText,
            followerText: optionalText,
            avatarUrl: optionalText,
            workTitle: optionalText,
            workUrl: optionalText,
            isDirectLink: z.boolean().optional(),
            tags: z.array(z.enum(["note", "camera", "live"])).optional(),
            amateur: z.boolean(),
            status: status.optional(),
          })
          .strict(),
      )
      .default([]),
    hotNotes: z
      .array(
        z
          .object({
            id,
            title: text,
            creatorName: text,
            creatorBio: optionalText,
            platform,
            track,
            likes: nonnegative.optional(),
            comments: nonnegative.optional(),
            shares: nonnegative.optional(),
            favorites: nonnegative.optional(),
            noteUrl: optionalText,
            status: status.optional(),
          })
          .strict(),
      )
      .default([]),
    announcements: z
      .array(
        z
          .object({
            id,
            title: text,
            summary: text,
            body: text,
            source: text,
            sourceUrl: z.string(),
            publishedAt: z.coerce.date(),
            categoryId: optionalText,
            tags: z.array(z.string()),
            audience: z.array(z.string()),
            status: status.optional(),
            pinned: z.boolean().optional(),
          })
          .strict(),
      )
      .default([]),
    jobs: z
      .array(
        z
          .object({
            id,
            title: text,
            category: z.enum(["yunying", "neirong", "xiaoyuan"]),
            headcount: nonnegative,
            location: z.string().optional(),
            jobType: z.string().optional(),
            experience: z.string().optional(),
            hourlyPay: nonnegative.nullable().optional(),
            monthlyPay: nonnegative.nullable().optional(),
            requirements: text,
            applyMethod: text,
            status: status.optional(),
            publishedAt: z.coerce.date().nullable().optional(),
          })
          .strict(),
      )
      .default([]),
    recruits: z
      .array(
        z
          .object({
            id,
            title: text,
            city: text,
            place: text,
            eventAt: z.coerce.date(),
            content: text,
            needCamera: nonnegative.optional(),
            gotCamera: nonnegative.optional(),
            needLive: nonnegative.optional(),
            gotLive: nonnegative.optional(),
            needNote: nonnegative.optional(),
            gotNote: nonnegative.optional(),
            needAmateur: nonnegative.optional(),
            gotAmateur: nonnegative.optional(),
            feePerPerson: nonnegative.nullable().optional(),
            status: z.enum(["open", "closing_soon", "full"]).optional(),
            publishedAt: z.coerce.date().nullable().optional(),
            ownerId: optionalText,
          })
          .strict(),
      )
      .default([]),
  })
  .strict();

export async function importRealData(
  raw: unknown,
  purgeSamples = false,
  purgeAll = false,
  database: PrismaClient = db,
) {
  const data = input.parse(raw);
  assertInput(data);
  return persist(data, purgeSamples, purgeAll, database);
}

/** 纯校验：不连库，返回各类型条数与需要人工确认的提示。 */
export function validateOnly(raw: unknown) {
  const data = input.parse(raw);
  const warnings = assertInput(data);
  return {
    counts: Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, rows.length])),
    warnings,
  };
}

/** 结构之外的一致性规则：ID 唯一、招募 got≤need、分类引用自查。返回无法离线判定的提示。 */
function assertInput(data: ReturnType<typeof input.parse>): string[] {
  for (const rows of Object.values(data)) {
    const ids = rows.map((row) => (row as { id: string }).id);
    if (new Set(ids).size !== ids.length) throw new Error("同一类型的 ID 不可重复");
  }
  for (const r of data.recruits) {
    for (const k of ["Camera", "Live", "Note", "Amateur"] as const) {
      const need = (r[`need${k}` as keyof typeof r] as number | undefined) ?? 0;
      const got = (r[`got${k}` as keyof typeof r] as number | undefined) ?? 0;
      if (need > 0 && got > need) throw new Error(`招募「${r.title}」的已招人数不得大于需招人数`);
    }
  }
  const inFile = new Set(data.categories.map((c) => c.id));
  const referenced = [
    ...data.courses.map((c) => c.categoryId),
    ...data.announcements.map((a) => a.categoryId).filter((v): v is string => !!v),
  ];
  return [...new Set(referenced.filter((id) => !inFile.has(id)))].map(
    (id) => `分类 ${id} 不在本文件内，需库中已存在，否则整批回滚`,
  );
}

async function persist(
  data: ReturnType<typeof input.parse>,
  purgeSamples: boolean,
  purgeAll: boolean,
  database: PrismaClient,
) {
  if (Object.values(data).every((rows) => rows.length === 0)) throw new Error("导入数据不能为空");
  if (purgeSamples && purgeAll) throw new Error("不能同时使用两种清理模式");
  return database.$transaction(
    async (tx) => {
      if (purgeAll) {
        await tx.application.deleteMany();
        await tx.lesson.deleteMany();
        await tx.course.deleteMany();
        await tx.announcement.deleteMany();
        await tx.hotNote.deleteMany();
        await tx.influencer.deleteMany();
        await tx.job.deleteMany();
        await tx.recruit.deleteMany();
        await tx.creator.deleteMany();
      } else if (purgeSamples) {
        await tx.application.updateMany({
          where: { recruit: { isSample: true } },
          data: { recruitId: null },
        });
        await tx.hotNote.deleteMany({ where: { isSample: true } });
        await tx.announcement.deleteMany({ where: { isSample: true } });
        await tx.job.deleteMany({ where: { isSample: true } });
        await tx.recruit.deleteMany({ where: { isSample: true } });
        // seed-v2 = 旧榜单种子，demo = scripts/seed-demo.ts；两批都必须随示例一起清掉。
        await tx.influencer.deleteMany({ where: { source: { in: ["seed-v2", "demo"] } } });
        await tx.creator.deleteMany();
        await tx.course.deleteMany({ where: { isSample: true } });
      }
      for (const row of data.categories) {
        const value = { ...row };
        await tx.category.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.courses) {
        const value = { ...row, isSample: false };
        await tx.course.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.influencers) {
        const value = { ...row, source: "real-import" };
        await tx.influencer.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.hotNotes) {
        const value = { ...row, isSample: false };
        await tx.hotNote.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.announcements) {
        const value = { ...row, isSample: false };
        await tx.announcement.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.jobs) {
        const value = { ...row, isSample: false };
        await tx.job.upsert({ where: { id: row.id }, create: value, update: value });
      }
      for (const row of data.recruits) {
        const value = { ...row, isSample: false };
        await tx.recruit.upsert({ where: { id: row.id }, create: value, update: value });
      }
      await dropUnusedDemoCategories(tx);
      return Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, rows.length]));
    },
    { timeout: 60_000 },
  ); // 多表删除和 upsert 必须在同一个有界事务内成功或回滚。
}

/** 清掉两种清理模式后仍无引用的演示分类（id 前缀 demo-cat- / sample-cat-），真实分类一律不动。 */
async function dropUnusedDemoCategories(tx: Prisma.TransactionClient) {
  const rows = await tx.category.findMany({
    where: { OR: [{ id: { startsWith: "demo-cat-" } }, { id: { startsWith: "sample-cat-" } }] },
    include: { _count: { select: { courses: true, announcements: true } } },
  });
  const ids = rows
    .filter((r) => r._count.courses === 0 && r._count.announcements === 0)
    .map((r) => r.id);
  if (ids.length) await tx.category.deleteMany({ where: { id: { in: ids } } });
}

async function main() {
  const args = process.argv.slice(2);
  const files = args.filter((arg) => !arg.startsWith("--"));
  const known = ["--purge-samples", "--purge-all-content", "--dry-run"];
  if (files.length !== 1 || args.some((arg) => arg.startsWith("--") && !known.includes(arg))) {
    throw new Error(
      "用法：tsx scripts/import-real-data.ts <数据.json> [--purge-samples|--purge-all-content] [--dry-run]",
    );
  }
  const data: unknown = JSON.parse(await readFile(files[0], "utf8"));
  // --dry-run：只做结构与枚举校验并打印条数，不连数据库、不写任何数据。
  if (args.includes("--dry-run")) {
    console.log(JSON.stringify({ dryRun: true, ...validateOnly(data) }, null, 2));
    return;
  }
  console.log(
    await importRealData(
      data,
      args.includes("--purge-samples"),
      args.includes("--purge-all-content"),
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
