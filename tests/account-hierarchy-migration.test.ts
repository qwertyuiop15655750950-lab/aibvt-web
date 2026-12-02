import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { db } from "../src/lib/db";

test("账号层级迁移在回填前提交新增枚举值", () => {
  const sql = readFileSync(
    "prisma/migrations/20261120220000_account_hierarchy/migration.sql",
    "utf8",
  );
  expect(sql).toMatch(
    /BEGIN;\s*[\s\S]*ADD VALUE IF NOT EXISTS 'student';[\s\S]*COMMIT;\s*(?:--[^\n]*\s+)*UPDATE "User" SET "memberType" = 'student'/,
  );
});

test.skipIf(process.env.AIBVT_DATABASE_TESTS !== "1")(
  "迁移后保留搜索列、热度生成列及对应索引",
  async () => {
    try {
      const columns = await db.$queryRaw<
        { table_name: string; column_name: string; is_generated: string }[]
      >`
      SELECT table_name, column_name, is_generated FROM information_schema.columns
      WHERE table_schema = current_schema() AND
        (table_name, column_name) IN (('Announcement', 'searchVector'), ('Course', 'searchVector'), ('HotNote', 'score'))
      ORDER BY table_name
    `;
      expect(columns).toEqual(
        ["Announcement", "Course", "HotNote"].map((table_name) => ({
          table_name,
          column_name: table_name === "HotNote" ? "score" : "searchVector",
          is_generated: "ALWAYS",
        })),
      );
      const indexes = await db.$queryRaw<{ indexname: string; indexdef: string }[]>`
      SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = current_schema()
        AND indexname IN ('Announcement_searchVector_idx', 'Course_searchVector_idx', 'HotNote_status_score_id_idx')
      ORDER BY indexname
    `;
      expect(indexes).toEqual([
        {
          indexname: "Announcement_searchVector_idx",
          indexdef: expect.stringContaining('USING gin ("searchVector")'),
        },
        {
          indexname: "Course_searchVector_idx",
          indexdef: expect.stringContaining('USING gin ("searchVector")'),
        },
        {
          indexname: "HotNote_status_score_id_idx",
          indexdef: expect.stringContaining("USING btree (status, score DESC, id)"),
        },
      ]);
    } finally {
      await db.$disconnect();
    }
  },
);
