import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { influencerCardView } from "../src/lib/influencer-view";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Task 7 creators / influencers / jobs / recruits", () => {
  test("missing follower/city are omitted, never rendered as 未查到/未知", () => {
    const v = influencerCardView({
      name: "A",
      platform: "douyin",
      track: "meiye",
      city: null,
      followerText: null,
      workTitle: "作品",
      workUrl: "https://www.douyin.com/video/1",
      isDirectLink: true,
    });
    expect(v.fansDisplay).toBeNull();
    expect(v.city).toBeNull();
    expect(JSON.stringify(v)).not.toContain("未查到");
    expect(JSON.stringify(v)).not.toContain("未知");
  });
  test("non-direct work link is not shown and marked 待复核", () => {
    const v = influencerCardView({
      name: "A",
      platform: "douyin",
      track: "meiye",
      city: "杭州",
      followerText: "75.8万",
      workTitle: "作品",
      workUrl: "https://dy.feigua.cn/rank/fans/15/day/20261027.html",
      isDirectLink: false,
    });
    expect(v.hasSource).toBe(false);
    expect(v.sourceUrl).toBeNull();
    const v2 = influencerCardView({
      name: "A",
      platform: "douyin",
      track: "meiye",
      city: null,
      followerText: null,
      workTitle: "作品",
      workUrl: "https://www.douyin.com/video/7538102903027928370",
      isDirectLink: true,
    });
    expect(v2.hasSource).toBe(true);
    expect(v2.sourceUrl).toBe("https://www.douyin.com/video/7538102903027928370");
  });
  test("full recruit detail disables apply button", () => {
    expect(read("src/app/recruits/[id]/page.tsx")).toContain("disabled");
  });
  test("jobs page shows salary line (2026-11-17 用户定：招聘卡片带时薪+月薪，推翻旧「无薪资数字」口径)", () => {
    const src = read("src/app/jobs/page.tsx");
    expect(src).toContain("job-payline");
    expect(src).toContain("月薪");
    expect(src).toContain("元/小时");
  });
  test("hot notes page ranks by engagement and keeps takedown entry", () => {
    const src = read("src/app/creators/page.tsx");
    expect(src).toContain("爆文笔记");
    expect(src).toContain("点赞");
    expect(src).toContain("下架");
  });
});
