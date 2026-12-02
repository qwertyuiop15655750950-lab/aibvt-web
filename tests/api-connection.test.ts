import { expect, test, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("../src/lib/db", () => ({
  db: {
    ...Object.fromEntries(
      ["course", "announcement", "influencer", "recruit", "job"].map((key) => [
        key,
        {
          findMany: read,
          count: vi.fn().mockResolvedValue(0),
        },
      ]),
    ),
    category: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("../src/lib/home", () => ({
  getHomeSections: vi.fn().mockRejectedValue(new Error("database unavailable")),
}));
vi.mock("../src/lib/hot-notes", () => ({
  getHotNotesRanked: vi.fn().mockRejectedValue(new Error("database unavailable")),
}));
import { GET as home } from "../src/app/api/v1/home/route";
import { GET as courses } from "../src/app/api/v1/courses/route";
import { GET as announcements } from "../src/app/api/v1/announcements/route";
import { GET as influencers } from "../src/app/api/v1/influencers/route";
import { GET as recruits } from "../src/app/api/v1/recruits/route";
import { GET as jobs } from "../src/app/api/v1/jobs/route";
import { GET as hotNotes } from "../src/app/api/v1/hot-notes/route";

test("数据库故障不伪装成成功空数据", async () => {
  const req = new Request("http://localhost/api/v1/test");
  const handlers = [courses, announcements, influencers, recruits, jobs];
  read.mockRejectedValue(new Error("database unavailable"));
  for (const response of [
    await home(),
    await hotNotes(req),
    ...(await Promise.all(handlers.map((GET) => GET(req)))),
  ]) {
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 50000, data: null });
    expect(response.headers.get("cache-control")).toContain("no-store");
  }
  read.mockResolvedValue([]);
  for (const GET of handlers) {
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ code: 0, data: { total: 0, items: [] } });
  }
});

test.each([
  ["page=2.5&pageSize=3.5", 2, 3, 3],
  ["page=Infinity&pageSize=50", 1_000_000, 50, 49_999_950],
])("小程序公告分页归整参数 %s，不把无效偏移发给数据库", async (query, page, pageSize, skip) => {
  read.mockClear().mockImplementation(async ({ skip, take }) => {
    if (!Number.isInteger(skip) || !Number.isInteger(take)) throw Error("分页参数不是整数");
    return [];
  });
  const response = await announcements(
    new Request("http://localhost/api/v1/announcements?" + query),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ data: { page, pageSize } });
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ skip, take: pageSize }));
});
