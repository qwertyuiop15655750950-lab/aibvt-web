import { expect, test } from "vitest";
import { videoRange } from "../src/lib/video-range";
test("视频拖动支持标准范围、后缀范围并拒绝非法范围", () => {
  expect(videoRange(null, 100)).toEqual({ start: 0, end: 99 });
  expect(videoRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 });
  expect(videoRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  expect(videoRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
  for (const value of ["bytes=100-", "bytes=20-10", "bytes=-0", "bytes=1-2,5-6", "invalid"]) expect(videoRange(value, 100)).toBeNull();
});
