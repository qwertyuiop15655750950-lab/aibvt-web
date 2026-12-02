import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { listHotNotes, listInfluencers, listJobs, listRecruits } from "../src/lib/public-api";
import { GET as influencers } from "../src/app/api/v1/influencers/route";
import { GET as influencer } from "../src/app/api/v1/influencers/[id]/route";

const TAG = `api-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

describe("三端公开读取服务层", () => {
  let amateurId = "";
  let normalId = "";

  beforeAll(async () => {
    const six = Array.from({ length: 6 }, (_, i) => i);
    await db.hotNote.createMany({
      data: six.map((i) => ({
        title: `${TAG}-${i}`,
        creatorName: TAG,
        platform: "shipinhao",
        track: "lvyou",
        likes: i + 1,
        status: "published",
      })),
    });
    await db.recruit.createMany({
      data: six.map((i) => ({
        title: `${TAG}-${i}`,
        city: "测试",
        place: TAG,
        eventAt: new Date(),
        content: TAG,
      })),
    });
    await db.job.createMany({
      data: six.map((i) => ({
        title: `${TAG}-${i}`,
        category: "yunying",
        headcount: 1,
        requirements: TAG,
        applyMethod: TAG,
        status: "published",
      })),
    });
    amateurId = (
      await db.influencer.create({
        data: {
          name: `${TAG}-素人`,
          platform: "douyin",
          track: "meiye",
          amateur: true,
          status: "published",
        },
      })
    ).id;
    normalId = (
      await db.influencer.create({
        data: {
          name: `${TAG}-正常`,
          platform: "xiaohongshu",
          track: "meizhuang",
          amateur: false,
          status: "published",
          isDirectLink: false,
          workUrl: "https://example.test/reference",
        },
      })
    ).id;
  });

  afterAll(async () => {
    const where = { title: { startsWith: `${TAG}-` } };
    await Promise.all([
      db.hotNote.deleteMany({ where }),
      db.recruit.deleteMany({ where }),
      db.job.deleteMany({ where }),
    ]);
    await db.influencer.deleteMany({ where: { name: { contains: TAG } } });
    await db.$disconnect();
  });

  test("listInfluencers 死锁 amateur=false：素人绝不泄露", async () => {
    // 新造达人 createdAt 最新，落在默认第 1 页之外；按赛道过滤 + 大页宽以保证覆盖到它们。
    const meiye = await listInfluencers({ track: "meiye", pageSize: 100 });
    expect(meiye.items.some((i) => i.id === amateurId)).toBe(false);
    const meizhuang = await listInfluencers({ track: "meizhuang", pageSize: 100 });
    expect(meizhuang.items.some((i) => i.id === normalId)).toBe(true);
    // DTO 根本不包含 amateur 字段，序列化后也不应出现该 key
    expect(JSON.stringify(meizhuang.items)).not.toContain("amateur");
  });

  test("listInfluencers 按 track / platform 过滤，素人仍不泄露", async () => {
    const byPlatform = await listInfluencers({ platform: "xiaohongshu", pageSize: 100 });
    expect(byPlatform.items.every((i) => i.platform === "xiaohongshu")).toBe(true);
    expect(byPlatform.items.some((i) => i.id === normalId)).toBe(true);
    const byTrack = await listInfluencers({ track: "meiye", pageSize: 100 });
    expect(byTrack.items.some((i) => i.id === amateurId)).toBe(false);
  });

  test("小程序公开列表和详情不返回未核实链接，仍保留已核实直链", async () => {
    const req = new Request("http://localhost/api/v1/influencers?q=" + TAG);
    const context = { params: Promise.resolve({ id: normalId }) };
    expect((await (await influencers(req)).json()).data.items).toEqual([
      expect.objectContaining({ id: normalId, workUrl: null, isDirectLink: false }),
    ]);
    expect((await (await influencer(req, context)).json()).data).toMatchObject({ workUrl: null });
    await db.influencer.update({ where: { id: normalId }, data: { isDirectLink: true } });
    expect((await (await influencer(req, context)).json()).data).toMatchObject({
      workUrl: "https://example.test/reference",
    });
  });

  test("listHotNotes 数据库级按热度降序、名次连续", async () => {
    const r = await listHotNotes({ platform: "shipinhao", track: "lvyou", pageSize: 5 });
    expect(r.items).toHaveLength(5);
    expect(r.total).toBeGreaterThanOrEqual(6);
    expect(r.items.map((n) => n.rank)).toEqual([1, 2, 3, 4, 5]);
    for (let i = 1; i < r.items.length; i++) {
      expect(r.items[i].score).toBeLessThanOrEqual(r.items[i - 1].score);
    }
  });

  test("listHotNotes 分页 offset 正确", async () => {
    const p1 = await listHotNotes({ platform: "shipinhao", track: "lvyou", page: 1, pageSize: 5 });
    const p2 = await listHotNotes({ platform: "shipinhao", track: "lvyou", page: 2, pageSize: 5 });
    expect(p2.items[0].rank).toBe(6);
    expect(p1.items[0].id).not.toBe(p2.items[0].id);
  });

  test("listRecruits / listJobs 分页返回", async () => {
    const rc = await listRecruits({ pageSize: 3 });
    expect(rc.items).toHaveLength(3);
    expect(rc.total).toBeGreaterThanOrEqual(6);
    const jb = await listJobs({ pageSize: 3 });
    expect(jb.items).toHaveLength(3);
    expect(jb.total).toBeGreaterThanOrEqual(6);
  });
});
