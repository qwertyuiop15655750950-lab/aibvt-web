import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { importRealData } from "../scripts/import-real-data";

let schema: string;
let isolated: PrismaClient;
let created = false;
const root = new URL(process.env.DATABASE_URL!);
const local = ["127.0.0.1", "localhost"].includes(root.hostname) && root.port === "5433";
const branch = process.env.AIBVT_PURGE_TEST_BRANCH;
if (
  !local &&
  !(
    branch &&
    /^br-[a-z0-9-]+$/.test(branch) &&
    root.hostname.endsWith(".neon.tech") &&
    root.hostname === process.env.AIBVT_PURGE_TEST_HOST &&
    root.searchParams.get("sslmode") === "require"
  )
) {
  throw new Error("清理测试仅允许本机 5433 或显式指定的 Neon 测试端点及分支");
}
const admin = new PrismaClient({ datasources: { db: { url: root.toString() } } });

const data = {
  influencers: [{ id: "real", name: "real", platform: "douyin", track: "meiye", amateur: false }],
};

beforeEach(async () => {
  if (!local) {
    const [identity] = await admin.$queryRaw<
      { id: string | null }[]
    >`SELECT current_setting('neon.branch_id', true) AS id`;
    expect(identity.id).toBe(branch);
  }
  schema = `step4_test_${process.pid}_${Date.now()}`;
  root.searchParams.set("schema", schema);
  // schema 指定 Prisma 模型的命名空间；同时约束 PostgreSQL 原生查询的搜索路径。
  root.searchParams.set("options", `-c search_path=${schema}`);
  isolated = new PrismaClient({ datasources: { db: { url: root.toString() } } });
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  created = true;
  const [ns] = await isolated.$queryRaw<{ name: string }[]>`SELECT current_schema() AS name`;
  expect(ns.name).toBe(schema);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: root.toString() },
    stdio: "pipe",
  });
}, 120_000);

afterEach(async () => {
  try {
    await isolated?.$disconnect();
    if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
  } finally {
    created = false;
    await admin.$disconnect();
  }
});

test("示例清理保留关联申请并解除招募外键，随后幂等导入", async () => {
  const user = await isolated.user.create({ data: { email: "purge@example.test" } });
  const recruit = await isolated.recruit.create({
    data: {
      title: "sample",
      city: "x",
      place: "x",
      eventAt: new Date(),
      content: "x",
      isSample: true,
    },
  });
  const application = await isolated.application.create({
    data: { userId: user.id, recruitId: recruit.id, city: "x", track: "meiye", contact: "x" },
  });
  const category = await isolated.category.create({ data: { name: "x", scope: "course" } });
  await isolated.course.create({
    data: {
      title: "sample",
      summary: "x",
      categoryId: category.id,
      isSample: true,
      lessons: { create: { order: 1, title: "sample" } },
    },
  });
  await isolated.influencer.create({
    data: { name: "sample", platform: "douyin", track: "meiye", source: "seed-v2" },
  });
  await isolated.creator.create({
    data: { name: "old", platform: "douyin", homeUrl: "x", isSample: false },
  });
  await importRealData(data, true, false, isolated);
  await importRealData(data, true, false, isolated);
  expect(
    (await isolated.application.findUniqueOrThrow({ where: { id: application.id } })).recruitId,
  ).toBeNull();
  expect(await isolated.recruit.count()).toBe(0);
  expect(await isolated.course.count()).toBe(0);
  expect(await isolated.lesson.count()).toBe(0);
  expect(await isolated.creator.count()).toBe(0);
  expect(await isolated.influencer.count()).toBe(1);
  expect(await isolated.user.count()).toBe(1);
}, 90_000);

test("全量清理仅清内容并导入，保留账号、字典、实名与审计", async () => {
  const user = await isolated.user.create({ data: { email: "all@example.test" } });
  await isolated.application.create({
    data: { userId: user.id, city: "x", track: "meiye", contact: "x" },
  });
  await isolated.influencer.create({ data: { name: "old", platform: "douyin", track: "meiye" } });
  await isolated.verification.create({
    data: { userId: user.id, memberType: "creator", realName: "x", phone: "x", idCardNo: "x" },
  });
  await isolated.auditLog.create({
    data: { userId: user.id, action: "test", targetType: "test", targetId: "x" },
  });
  await isolated.recruit.create({
    data: {
      title: "real-old",
      city: "x",
      place: "x",
      eventAt: new Date(),
      content: "x",
      isSample: false,
    },
  });
  const category = await isolated.category.create({ data: { name: "all", scope: "course" } });
  await isolated.course.create({
    data: {
      title: "old",
      summary: "x",
      categoryId: category.id,
      lessons: { create: { order: 1, title: "old" } },
    },
  });
  await isolated.announcement.create({
    data: {
      title: "old",
      summary: "x",
      body: "x",
      source: "x",
      sourceUrl: "",
      publishedAt: new Date(),
      tags: [],
      audience: [],
    },
  });
  await isolated.hotNote.create({
    data: { title: "old", creatorName: "old", platform: "douyin", track: "meiye" },
  });
  await isolated.job.create({
    data: { title: "old", category: "yunying", headcount: 1, requirements: "x", applyMethod: "x" },
  });
  await isolated.creator.create({ data: { name: "old", platform: "douyin", homeUrl: "x" } });
  await expect(
    importRealData(
      {
        ...data,
        announcements: [
          {
            id: "invalid",
            title: "x",
            summary: "x",
            body: "x",
            source: "x",
            sourceUrl: "",
            publishedAt: "2026-01-01",
            categoryId: "missing",
            tags: [],
            audience: [],
          },
        ],
      },
      false,
      true,
      isolated,
    ),
  ).rejects.toMatchObject({ code: "P2003" });
  expect(await isolated.application.count()).toBe(1);
  expect(await isolated.recruit.count()).toBe(1);
  await importRealData(data, false, true, isolated);
  expect(await isolated.application.count()).toBe(0);
  expect(await isolated.recruit.count()).toBe(0);
  expect(await isolated.influencer.count()).toBe(1);
  expect(await isolated.course.count()).toBe(0);
  expect(await isolated.lesson.count()).toBe(0);
  expect(await isolated.announcement.count()).toBe(0);
  expect(await isolated.hotNote.count()).toBe(0);
  expect(await isolated.job.count()).toBe(0);
  expect(await isolated.creator.count()).toBe(0);
  expect(await isolated.user.count()).toBe(1);
  expect(await isolated.category.count()).toBe(1);
  expect(await isolated.verification.count()).toBe(1);
  expect(await isolated.auditLog.count()).toBe(1);
}, 90_000);

test("T2 存证外键阻止全量清理删除关联申请", async () => {
  const user = await isolated.user.create({ data: { email: "signed@example.test" } });
  const app = await isolated.application.create({
    data: { userId: user.id, city: "x", track: "meiye", contact: "x", status: "approved" },
  });
  const contract = await isolated.creatorContract.create({
    data: {
      userId: user.id,
      applicationId: app.id,
      templateVersion: "fixture",
      contentSnapshot: "保留协议原文",
      realName: "同学",
      maskedIdCard: "3422**********1234",
    },
  });
  await expect(importRealData(data, false, true, isolated)).rejects.toThrow(
    /CreatorContract_applicationId_fkey/,
  );
  expect(await isolated.application.findUnique({ where: { id: app.id } })).not.toBeNull();
  expect(await isolated.creatorContract.findUnique({ where: { id: contract.id } })).toEqual(
    contract,
  );
});
