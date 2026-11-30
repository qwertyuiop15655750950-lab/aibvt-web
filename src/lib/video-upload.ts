import { mkdir, open, rename, statfs, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getUploadDir } from "./uploads";
import { ossEnabled, putPrivateVideo, deleteObject } from "./oss";

export const MAX_VIDEO_BYTES = 2 * 1024 ** 3;
export async function removeVideo(storageKey: string, storage?: string) {
  if (!/^videos\/[0-9a-f-]{36}\.(mp4|webm)$/.test(storageKey)) throw Error("非法视频路径");
  if (storage === "oss") {
    if (!await deleteObject("private", storageKey)) throw Error("视频清理失败");
  } else await unlink(path.join(getUploadDir(), storageKey));
}
export function videoExtension(header: Buffer): string | null {
  if (header.length >= 12 && header.toString("ascii", 4, 8) === "ftyp") return "mp4";
  if (header.length >= 4 && header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  return null;
}
export async function saveVideo(body: ReadableStream<Uint8Array>, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_VIDEO_BYTES) throw Error("视频大小必须在2GB以内");
  const dir = path.join(getUploadDir(), "videos");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const disk = await statfs(dir);
  if (disk.bavail * disk.bsize < size + 1024 ** 3) throw Error("服务器剩余空间不足");
  const id = randomUUID();
  const temporary = path.join(dir, id + ".part");
  const handle = await open(temporary, "wx", 0o600);
  const reader = body.getReader();
  let received = 0, header = Buffer.alloc(0), finalPath = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      received += chunk.value.byteLength;
      if (received > size) throw Error("上传大小不匹配");
      if (header.length < 16) header = Buffer.concat([header, Buffer.from(chunk.value.subarray(0, 16 - header.length))]);
      let offset = 0;
      while (offset < chunk.value.length) {
        const result = await handle.write(chunk.value, offset, chunk.value.length - offset);
        if (!result.bytesWritten) throw Error("文件写入失败");
        offset += result.bytesWritten;
      }
    }
    if (received !== size) throw Error("视频未完整上传");
    const ext = videoExtension(header);
    if (!ext) throw Error("文件内容不是支持的视频容器");
    await handle.close();
    const storageKey = "videos/" + id + "." + ext;
    if (ossEnabled()) {
      // Keep the validated temporary file on disk rather than buffering a 2GB video in memory.
      await putPrivateVideo(storageKey, temporary, ext === "webm" ? "video/webm" : "video/mp4");
      await unlink(temporary).catch(() => {});
      return { id, size: received, storageKey, storage: "oss" as const };
    }
    finalPath = path.join(dir, id + "." + ext);
    await rename(temporary, finalPath);
    return { id, size: received, storageKey };
  } catch (error) {
    await handle.close().catch(() => {});
    await unlink(temporary).catch(() => {});
    throw error;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
