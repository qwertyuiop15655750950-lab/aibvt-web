import { expect, test } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { importRealData, validateOnly } from "../scripts/import-real-data";

// 不连库：只验证导入文件的 schema 校验在进入事务之前完成。
function stubClient() {
  let called = false;
  const client = {
    $transaction: async () => {
      called = true;
      return {};
    },
  } as unknown as PrismaClient;
  return { client, called: () => called };
}

test("合法分类+课程会进入导入事务", async () => {
  const s = stubClient();
  await importRealData(
    {
      categories: [{ id: "cat-1", name: "账号基础", scope: "course", sort: 1 }],
      courses: [
        {
          id: "c-1",
          title: "从 0 到 1",
          summary: "简介",
          categoryId: "cat-1",
          difficulty: "beginner",
          teacher: "教研组",
        },
      ],
    },
    false,
    false,
    s.client,
  );
  expect(s.called()).toBe(true);
});

test("课程缺字段或分类 scope 非法时拒绝，且不碰数据库", async () => {
  const bad = stubClient();
  await expect(
    importRealData(
      { courses: [{ id: "c-1", title: "", summary: "x", categoryId: "cat-1" }] },
      false,
      false,
      bad.client,
    ),
  ).rejects.toThrow();
  await expect(
    importRealData(
      { categories: [{ id: "cat-1", name: "x", scope: "post" }] },
      false,
      false,
      bad.client,
    ),
  ).rejects.toThrow();
  expect(bad.called()).toBe(false);
});

test("同一类型 ID 重复直接拒绝", async () => {
  const s = stubClient();
  await expect(
    importRealData(
      {
        categories: [
          { id: "cat-1", name: "A", scope: "course" },
          { id: "cat-1", name: "B", scope: "course" },
        ],
      },
      false,
      false,
      s.client,
    ),
  ).rejects.toThrow("ID 不可重复");
  expect(s.called()).toBe(false);
});

test("招募已招人数大于需招人数时直接拒绝（导入不绕过商家接口的约束）", async () => {
  const s = stubClient();
  await expect(
    importRealData(
      {
        recruits: [
          {
            id: "rc-1",
            title: "x",
            city: "无锡",
            place: "x",
            eventAt: "2026-12-01T10:00:00+08:00",
            content: "x",
            needCamera: 1,
            gotCamera: 2,
          },
        ],
      },
      false,
      false,
      s.client,
    ),
  ).rejects.toThrow("已招人数不得大于需招人数");
  expect(s.called()).toBe(false);
});

test("dry-run 提示引用了文件外分类", () => {
  const r = validateOnly({
    courses: [{ id: "c-1", title: "t", summary: "s", categoryId: "cat-outside" }],
  });
  expect(r.counts.courses).toBe(1);
  expect(r.warnings.join()).toContain("cat-outside");
});
