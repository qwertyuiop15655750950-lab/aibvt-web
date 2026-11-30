import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET, POST } from "../src/app/api/v1/courses/[id]/playback/[lessonId]/route";

const mock = vi.hoisted(() => ({ activeUser: vi.fn(), findLesson: vi.fn(), findVideo: vi.fn() }));
vi.mock("../src/lib/api-user", () => ({ activeApiUser: mock.activeUser }));
vi.mock("../src/lib/db", () => ({ db: { lesson: { findFirst: mock.findLesson }, auditLog: { findFirst: mock.findVideo } } }));

const videoId = "12345678-1234-1234-1234-123456789abc";
const storageKey = `videos/${videoId}.mp4`;
const origin = "https://example.invalid";
const route = "/api/v1/courses/course/playback/lesson";
const context = { params: Promise.resolve({ id: "course", lessonId: "lesson" }) };
const issue = () => POST(new Request(origin + route, { method: "POST" }), context);
const read = (url: string, range?: string) => GET(new Request(origin + url, { headers: range ? { Range: range } : {} }), context);
let dir: string;
let status: string;

beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubEnv("NEXTAUTH_SECRET", "test-playback-key");
  dir = await mkdtemp(path.join(tmpdir(), "aibvt-playback-"));
  vi.stubEnv("UPLOAD_DIR", dir);
  await mkdir(path.join(dir, "videos"));
  await writeFile(path.join(dir, storageKey), "0123456789");
  status = "published";
  mock.activeUser.mockResolvedValue({ id: "student", role: "member" });
  mock.findLesson.mockImplementation(async ({ where }) =>
    where.course.status === status && where.id === "lesson" && where.courseId === "course"
      ? { videoUrl: `/api/v1/admin/videos/${videoId}` }
      : null);
  mock.findVideo.mockResolvedValue({ detail: JSON.stringify({ storage: "local", storageKey }) });
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

async function authorize() {
  const response = await issue();
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  const body = await response.json();
  expect(body.code).toBe(0);
  return body.data.playbackUrl as string;
}

test("published lessons stream bytes with 200, 206 and 416", async () => {
  const url = await authorize();
  const full = await read(url);
  expect(full.status).toBe(200);
  expect(await full.text()).toBe("0123456789");
  const partial = await read(url, "bytes=2-4");
  expect(partial.status).toBe(206);
  expect(partial.headers.get("Content-Range")).toBe("bytes 2-4/10");
  expect(await partial.text()).toBe("234");
  expect((await read(url, "bytes=10-")).status).toBe(416);
});

test.each(["draft", "archived"])("%s denies new and previously authorized playback", async (state) => {
  const url = await authorize();
  status = state;
  expect((await issue()).status).toBe(403);
  expect((await read(url)).status).toBe(403);
  expect(mock.findVideo).not.toHaveBeenCalled();
});

test("missing, tampered and expired credentials are rejected before reading storage", async () => {
  mock.activeUser.mockResolvedValueOnce(null);
  expect((await issue()).status).toBe(401);
  const url = await authorize();
  expect((await read(route)).status).toBe(401);
  expect((await read(url.replace(/\.[^.]+$/, ".invalid"))).status).toBe(403);
  const later = Date.now() + 901_000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  expect((await read(url)).status).toBe(403);
  expect(mock.findVideo).not.toHaveBeenCalled();
});
