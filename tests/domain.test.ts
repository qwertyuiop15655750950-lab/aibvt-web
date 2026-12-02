import { describe, expect, test } from "vitest";
import { canApply, recruitSummary } from "../src/lib/recruit";
import {
  publishContent,
  archiveContent,
  validateTransition,
  validateTransitionFor,
} from "../src/lib/publish";
import { reviewApplication } from "../src/lib/review";
import { jsonLd, pageMeta } from "../src/lib/seo";

const full = {
  needCamera: 2,
  gotCamera: 2,
  needLive: 1,
  gotLive: 1,
  needNote: 1,
  gotNote: 0,
  needAmateur: 0,
  gotAmateur: 0,
  status: "open" as const,
};
const open = { ...full, gotCamera: 1, gotLive: 0 };

describe("Task 4 domain", () => {
  test("recruitSummary never exceeds need", () => {
    const s = recruitSummary(full);
    expect(s.remaining.camera).toBe(0);
    expect(s.remaining.note).toBe(1);
    expect(s.isFull).toBe(false); // note slot still open
    const s2 = recruitSummary({ ...full, gotNote: 1 });
    expect(s2.isFull).toBe(true);
  });
  test("canApply false when full or closed", () => {
    expect(canApply({ ...full, gotNote: 1 })).toBe(false);
    expect(canApply({ ...open, status: "full" as const })).toBe(false);
    expect(canApply(open)).toBe(true);
  });
  test("reviewApplication rejects without note", async () => {
    const db = fakeDb();
    await expect(
      reviewApplication(db as never, "app1", "rejected", undefined, "admin1"),
    ).rejects.toThrow(/原因/);
  });
  test("reviewApplication needs_info requires an actionable note", async () => {
    const db = fakeDb();
    await expect(
      reviewApplication(db as never, "app1", "needs_info", undefined, "admin1"),
    ).rejects.toThrow(/补资料/);
  });
  test("reviewApplication approved creates Influencer source=application", async () => {
    const db = fakeDb();
    const out = await reviewApplication(db as never, "app1", "approved", undefined, "admin1");
    expect(out.status).toBe("approved");
    expect(db.influencer.created[0]).toMatchObject({ source: "application", name: "测试达人" });
  });
  test("报名审核不得接管已有公开档案", async () => {
    const db = fakeDb(true);
    const out = await reviewApplication(db as never, "app1", "approved", undefined, "admin1");
    expect(out.status).toBe("needs_info");
    expect(db.influencer.created).toHaveLength(0);
  });
  test("publishContent refuses sample items", async () => {
    const db = fakeDb();
    await expect(publishContent(db as never, "announcement", "sample1", "admin1")).rejects.toThrow(
      /示例/,
    );
  });
  test("publishContent publishes a draft and audits", async () => {
    const db = fakeDb();
    const out = await publishContent(db as never, "announcement", "draft1", "admin1");
    expect(out.status).toBe("published");
    expect(db.auditLog.created.length).toBe(1);
  });
  test("publishContent publishes a course without publishedAt (P0-1)", async () => {
    const db = fakeDb();
    const out = await publishContent(db as never, "course", "course1", "admin1");
    expect(out.status).toBe("published");
    expect(
      (db as unknown as { __lastUpdate: Record<string, Record<string, unknown>> }).__lastUpdate
        .course,
    ).not.toHaveProperty("publishedAt");
  });
  test("recruit publish/archive use open/full machine (P0-2)", async () => {
    const db = fakeDb();
    expect(validateTransitionFor("recruit", "open", "publish")).toBe("open");
    expect(validateTransitionFor("recruit", "open", "archive")).toBe("full");
    expect(() => validateTransitionFor("recruit", "full", "archive")).toThrow(/非法状态流转/);
    const out = await publishContent(db as never, "recruit", "recruit1", "admin1");
    expect(out.status).toBe("open");
    const archived = await archiveContent(db as never, "recruit", "recruit1", "admin1");
    expect(archived.status).toBe("full");
  });
  test("reviewApplication approved without accountName becomes needs_info, no influencer invented (P1-13)", async () => {
    const db = fakeDb();
    const out = await reviewApplication(db as never, "app-noname", "approved", undefined, "admin1");
    expect(out.status).toBe("needs_info");
    expect(db.influencer.created.length).toBe(0);
    expect(db.influencer.created.find((i) => i.name === "未命名达人")).toBeUndefined();
  });
  test("reviewApplication approved with unrecognizable platform becomes needs_info (P1-13)", async () => {
    const db = fakeDb();
    const out = await reviewApplication(db as never, "app-badurl", "approved", undefined, "admin1");
    expect(out.status).toBe("needs_info");
    expect(db.influencer.created.length).toBe(0);
  });
  test("illegal status transition throws", () => {
    expect(() => validateTransition("published", "draft")).toThrow();
    expect(validateTransition("draft", "published")).toBe(true);
  });
  test("pageMeta/jsonLd produce canonical + Organization", () => {
    const m = pageMeta({ title: "测试", description: "描述", path: "/announcements" });
    expect(m.alternates?.canonical).toBe("https://www.aibvt.com/announcements");
    expect(m.openGraph?.title).toBe("测试 | 红薯商书院");
    const ld = jsonLd("Organization", {});
    expect(ld["@type"]).toBe("Organization");
  });
});

function fakeDb(hasInfluencer = false) {
  const apps: Record<string, Record<string, unknown>> = {
    app1: {
      id: "app1",
      userId: "user1",
      status: "pending",
      name: "测试达人",
      accountName: "测试达人",
      accountUrl: "https://www.xiaohongshu.com/user/test",
      track: "meiye",
      platform: "douyin",
      city: "无锡",
    },
    "app-noname": {
      id: "app-noname",
      status: "pending",
      name: "",
      accountName: "",
      accountUrl: "https://www.xiaohongshu.com/user/test",
      track: "meiye",
      city: "无锡",
    },
    "app-badurl": {
      id: "app-badurl",
      status: "pending",
      name: "有名字",
      accountName: "有名字",
      accountUrl: "https://example.com/unknown",
      track: "meiye",
      city: "无锡",
    },
  };
  const anns: Record<string, { id: string; status: string; isSample: boolean }> = {
    sample1: { id: "sample1", status: "draft", isSample: true },
    draft1: { id: "draft1", status: "draft", isSample: false },
  };
  const influencer = { created: [] as Record<string, unknown>[] };
  const rows: Record<string, Record<string, { id: string; status: string; isSample: boolean }>> = {
    course: { course1: { id: "course1", status: "draft", isSample: false } },
    recruit: { recruit1: { id: "recruit1", status: "open", isSample: false } },
  };
  const lastUpdate: Record<string, Record<string, unknown>> = {};
  const modelOf = (type: string) => ({
    findUnique: async ({ where }: { where: { id: string } }) => rows[type]?.[where.id] ?? null,
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      lastUpdate[type] = data;
      Object.assign(rows[type][where.id], data);
      return rows[type][where.id];
    },
  });
  const auditLog = {
    created: [] as Record<string, unknown>[],
    create: async ({ data }: { data: Record<string, unknown> }) => {
      auditLog.created.push(data);
      return data;
    },
  };
  return {
    influencer,
    course: modelOf("course"),
    recruit: modelOf("recruit"),
    auditLog,
    application: {
      findUnique: async ({ where }: { where: { id: string } }) => apps[where.id] ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        Object.assign(apps[where.id], data);
        return apps[where.id];
      },
    },
    announcement: {
      findUnique: async ({ where }: { where: { id: string } }) => anns[where.id] ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        Object.assign(anns[where.id], data);
        return anns[where.id];
      },
    },
    auditLogCreate: auditLog,
    __lastUpdate: lastUpdate,
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        application: {
          findUnique: async ({ where }: { where: { id: string } }) => apps[where.id] ?? null,
          updateMany: async ({
            where,
            data,
          }: {
            where: { id: string; status?: string };
            data: Record<string, unknown>;
          }) => {
            const row = apps[where.id];
            if (!row || (where.status !== undefined && row.status !== where.status))
              return { count: 0 };
            Object.assign(row, data);
            return { count: 1 };
          },
        },
        $queryRaw: async () => [],
        verification: {
          findFirst: async () => ({
            realName: "测试",
            idCardNo: "342200200012011234",
            phone: "13800000000",
          }),
        },
        creatorContract: { findFirst: async () => null, create: async () => ({ id: "contract1" }) },
        influencer: {
          createMany: async ({ data }: { data: Record<string, unknown> }) => {
            if (hasInfluencer) return { count: 0 };
            influencer.created.push(data);
            return { count: 1 };
          },
        },
        auditLog: {
          create: async ({ data }: { data: Record<string, unknown> }) => {
            auditLog.created.push(data);
            return data;
          },
        },
      }),
  };
}
