import { randomUUID } from "node:crypto";
import { link, mkdir, open, stat, statfs, unlink } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { fail, ok } from "@/lib/api-response";
import { hasMoneyClaim } from "@/lib/content-guard";
import { db } from "@/lib/db";
import { ossEnabled, putPrivateVideo } from "@/lib/oss";
import { getUploadDir } from "@/lib/uploads";
import { MAX_VIDEO_BYTES, videoExtension } from "@/lib/video-upload";
import { privateJson, forbidden, verifiedMember } from "@/lib/workbench-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const CHUNK = 1024 ** 2;
const start = z
  .object({
    title: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine((s) => !hasMoneyClaim(s)),
    size: z.number().int().min(1).max(MAX_VIDEO_BYTES),
  })
  .strict();

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !(await verifiedMember(user, "creator"))) return forbidden();
  const data = start.safeParse(await req.json().catch(() => null));
  if (!data.success) return privateJson(fail("请输入合规标题并选择不超过 2GB 的视频"), 400);
  const id = randomUUID();
  await db.auditLog.create({
    data: {
      id,
      userId: user.id,
      targetId: id,
      targetType: "video",
      action: "video.staging",
      detail: JSON.stringify(data.data),
    },
  });
  return privateJson(ok({ id, offset: 0 }), 201);
}

async function videoUser(req: Request) {
  const user = await activeApiUser(req);
  return (await verifiedMember(user, "creator")) ? user : null;
}

function videoPath(id: string) {
  return path.join(getUploadDir(), "videos", id + ".part");
}
function resumable(received: number, size: number) {
  return received === size ? received : Math.floor(received / CHUNK) * CHUNK;
}
async function bytes(file: string) {
  return stat(file)
    .then((info) => info.size)
    .catch((error) => {
      if (error.code === "ENOENT") return 0;
      throw error;
    });
}

async function record(userId: string, id: string | null) {
  if (!z.uuid().safeParse(id).success) return null;
  return db.auditLog.findFirst({
    where: {
      id: id!,
      userId,
      action: { in: ["video.staging", "video.upload"] },
      targetType: "video",
    },
  });
}

export async function GET(req: Request) {
  const user = await videoUser(req);
  if (!user) return forbidden();
  const row = await record(user.id, new URL(req.url).searchParams.get("id"));
  if (!row?.detail) return forbidden();
  const { size } = JSON.parse(row.detail);
  const complete = row.action === "video.upload";
  return privateJson(
    ok({
      id: row.id,
      offset: complete ? size : resumable(await bytes(videoPath(row.id)), size),
      complete,
    }),
  );
}

async function readChunk(req: Request, limit: number) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      received += result.value.byteLength;
      if (received > limit) return null;
      chunks.push(result.value);
    }
    return received === limit ? Buffer.concat(chunks, received) : null;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

async function finish(file: string, id: string) {
  const handle = await open(file, "r");
  const head = Buffer.alloc(16);
  let ext: string | null;
  try {
    const read = await handle.read(head, 0, head.length, 0);
    ext = videoExtension(head.subarray(0, read.bytesRead));
  } finally {
    await handle.close();
  }
  if (!ext) return null;
  const storageKey = `videos/${id}.${ext}`;
  if (ossEnabled()) {
    await putPrivateVideo(storageKey, file, ext === "mp4" ? "video/mp4" : "video/webm");
    return { storageKey, storage: "oss" };
  }
  try {
    await link(file, path.join(getUploadDir(), storageKey));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  return { storageKey };
}

export async function PATCH(req: Request) {
  const user = await videoUser(req);
  if (!user) return forbidden();
  const row = await record(user.id, req.headers.get("x-video-id"));
  if (!row?.detail) return forbidden();
  const { size, title } = JSON.parse(row.detail);
  if (row.action === "video.upload")
    return privateJson(ok({ id: row.id, offset: size, complete: true }));
  const offset = Number(req.headers.get("x-video-offset"));
  const finalize = req.headers.get("x-video-complete") === "1";
  if (
    !req.headers.has("x-video-offset") ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > size ||
    (finalize && offset !== size)
  ) {
    return privateJson(fail("上传位置错误"), 400);
  }
  const expected = Math.min(CHUNK, size - offset);
  if (!finalize && (offset % CHUNK || !expected)) return privateJson(fail("上传分片位置错误"), 400);
  const chunk = finalize ? null : await readChunk(req, expected).catch(() => null);
  if (!finalize && !chunk) return privateJson(fail("分片未完整接收，请重试"), 400);
  const file = videoPath(row.id);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const lockPath = file + ".lock";
  // shortcut: single upload volume, move to shared multipart storage for a multi-node deployment.
  const lock = await open(lockPath, "wx").catch((err) => {
    if (err.code === "EEXIST") return null;
    throw err;
  });
  if (!lock) return privateJson(fail("上一请求仍在处理，请稍后重试"), 409);
  try {
    const current = await record(user.id, row.id);
    if (!current) return forbidden();
    if (current.action === "video.upload")
      return privateJson(ok({ id: row.id, offset: size, complete: true }));
    const fileSize = await bytes(file);
    const received = resumable(fileSize, size);
    if (finalize) {
      if (received !== size) return privateJson(fail("视频尚未传输完成"), 409);
      const saved = await finish(file, row.id);
      if (!saved) {
        await unlink(file);
        return privateJson(fail("文件不是 MP4 或 WebM 视频，请重新选择"), 400);
      }
      await db.auditLog.update({
        where: { id: row.id },
        data: {
          action: "video.upload",
          detail: JSON.stringify({ ...saved, id: row.id, size, title }),
        },
      });
      await unlink(file).catch(() => undefined);
      return privateJson(ok({ id: row.id, offset: size, complete: true }));
    }
    if (offset < received && offset + expected <= received)
      return privateJson(ok({ id: row.id, offset: received }));
    if (offset !== received) return privateJson(fail("上传位置已变更，请重试"), 409);
    const disk = await statfs(path.dirname(file));
    if (disk.bavail * disk.bsize < expected + 1024 ** 3)
      return privateJson(fail("服务器存储空间不足"), 507);
    if (offset === 0 && !videoExtension(chunk!))
      return privateJson(fail("仅支持 MP4 或 WebM 视频"), 400);
    const handle = await open(file, "a", 0o600);
    try {
      if (fileSize !== received) await handle.truncate(received);
      await handle.writeFile(chunk!);
    } catch (err) {
      await handle.truncate(offset);
      throw err;
    } finally {
      await handle.close();
    }
    return privateJson(ok({ id: row.id, offset: received + expected }));
  } catch {
    return privateJson(fail("上传未完成，请稍后重试"), 503);
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}
