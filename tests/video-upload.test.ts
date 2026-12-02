import { beforeEach, expect, test, vi } from "vitest";
const oss = vi.hoisted(() => ({ enabled: vi.fn(), put: vi.fn(), remove: vi.fn() }));
vi.mock("../src/lib/oss", () => ({
  ossEnabled: oss.enabled,
  putPrivateVideo: oss.put,
  deleteObject: oss.remove,
}));
beforeEach(() => {
  vi.resetAllMocks();
  oss.enabled.mockReturnValue(false);
});
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { videoExtension, saveVideo, MAX_VIDEO_BYTES } from "../src/lib/video-upload";
test("视频文件头拒绝伪装图片，识别容器", () => {
  expect(videoExtension(Buffer.from("0000ftypisom"))).toBe("mp4");
  expect(videoExtension(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe("webm");
  expect(videoExtension(Buffer.from("not a video"))).toBeNull();
});
test("真实写盘保留完整内容，失败清理临时文件", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "video-upload-"));
  vi.stubEnv("UPLOAD_DIR", dir);
  const bytes = Buffer.from("0000ftypisom-video-test");
  const stream = (data: Buffer) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(data.subarray(0, 3));
        c.enqueue(data.subarray(3));
        c.close();
      },
    });
  try {
    const saved = await saveVideo(stream(bytes), bytes.length);
    expect(await readFile(path.join(dir, saved.storageKey))).toEqual(bytes);
    await expect(saveVideo(stream(bytes), bytes.length + 1)).rejects.toThrow("未完整");
    await expect(saveVideo(stream(Buffer.from("invalid content")), 15)).rejects.toThrow();
    await expect(
      saveVideo(
        new ReadableStream({
          start(c) {
            c.error(new Error("disconnected"));
          },
        }),
        12,
      ),
    ).rejects.toThrow("disconnected");
    expect(await readdir(path.join(dir, "videos"))).toEqual([path.basename(saved.storageKey)]);
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});
test("写盘前拒绝空文件与超过2GB的文件", async () => {
  await expect(saveVideo(new ReadableStream(), 0)).rejects.toThrow();
  await expect(saveVideo(new ReadableStream(), MAX_VIDEO_BYTES + 1)).rejects.toThrow();
});

test("配置OSS时保存到私有桶并清理暂存，上传失败不留下本地素材", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "video-oss-"));
  vi.stubEnv("UPLOAD_DIR", dir);
  oss.enabled.mockReturnValue(true);
  const bytes = Buffer.from("0000ftypisom-video-test");
  const stream = () =>
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    });
  try {
    oss.put.mockImplementation(async (_key, file) => {
      expect(await readFile(file)).toEqual(bytes);
    });
    const result = await saveVideo(stream(), bytes.length);
    expect(result.storage).toBe("oss");
    expect(oss.put).toHaveBeenCalledWith(
      result.storageKey,
      expect.stringMatching(/\.part$/),
      "video/mp4",
    );
    expect(await readdir(path.join(dir, "videos"))).toEqual([]);
    oss.put.mockRejectedValue(new Error("OSS unavailable"));
    await expect(saveVideo(stream(), bytes.length)).rejects.toThrow("OSS unavailable");
    expect(await readdir(path.join(dir, "videos"))).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});
