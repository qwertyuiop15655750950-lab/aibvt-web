import { afterEach, expect, test, vi } from "vitest";
import { issuePlayback, uploadedVideoId, validPlayback } from "../src/lib/course-playback";
import { videoRange } from "../src/lib/video-range";

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

test("playback is bound to course, lesson and asset, and expires", () => {
  vi.stubEnv("NEXTAUTH_SECRET", "unit-test-only");
  vi.useFakeTimers();
  const token = issuePlayback("c", "l", "v")!;
  expect(validPlayback(token, "c", "l", "v")).toBe(true);
  expect(validPlayback(token, "b", "l", "v")).toBe(false);
  expect(validPlayback(token, "c", "m", "v")).toBe(false);
  expect(validPlayback(token, "c", "l", "w")).toBe(false);
  expect(validPlayback(token.replace(/\.[^.]+$/, ".invalid"), "c", "l", "v")).toBe(false);
  vi.advanceTimersByTime(900_000);
  expect(validPlayback(token, "c", "l", "v")).toBe(false);
});

test("legacy stored upload addresses are recognized without fetching their origin", () => {
  const path = "/api/v1/admin/videos/12345678-1234-1234-1234-123456789012";
  expect(uploadedVideoId(path)).toBe(path.split("/").at(-1));
  expect(uploadedVideoId(path + "/other")).toBeUndefined();
  expect(uploadedVideoId("https://legacy.invalid" + path + "?v=1")).toBe(path.split("/").at(-1));
  expect(uploadedVideoId("https://other.invalid/videos/example.mp4")).toBeUndefined();
});

test("single byte ranges accept seek and suffix but reject invalid requests", () => {
  expect(videoRange("bytes=2-4", 10)).toEqual({ start: 2, end: 4 });
  expect(videoRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
  expect(videoRange("bytes=10-", 10)).toBeNull();
  expect(videoRange("bytes=0-1,3-4", 10)).toBeNull();
  expect(videoRange("", 10)).toBeNull();
});
