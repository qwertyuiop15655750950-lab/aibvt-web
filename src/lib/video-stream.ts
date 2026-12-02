import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { db } from "@/lib/db";
import { getUploadDir } from "@/lib/uploads";
import { videoRange } from "@/lib/video-range";
import { privateVideoUrl, ossEnabled } from "@/lib/oss";

export async function streamUploadedVideo(req: Request, id: string, proxy = false) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  try {
    const record = await db.auditLog.findFirst({
      where: { action: "video.upload", targetType: "video", targetId: id },
    });
    const detail = record?.detail ? JSON.parse(record.detail) : null;
    if (!detail || !new RegExp("^videos/" + id + "\\.(mp4|webm)$").test(detail.storageKey))
      return new Response(null, { status: 404 });
    if (detail.storage === "oss") {
      if (!ossEnabled()) return new Response(null, { status: 503 });
      if (proxy) {
        const range = req.headers.get("range");
        if (range !== null && !videoRange(range, Number.MAX_SAFE_INTEGER))
          return new Response(null, { status: 416 });
        const result = await fetch(await privateVideoUrl(detail.storageKey), {
          cache: "no-store",
          redirect: "error",
          signal: req.signal,
          headers: { "Accept-Encoding": "identity", ...(range === null ? {} : { Range: range }) },
        });
        if (![200, 206, 416].includes(result.status)) {
          await result.body?.cancel();
          return new Response(null, { status: 502 });
        }
        const headers = new Headers({
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Type": detail.storageKey.endsWith(".webm") ? "video/webm" : "video/mp4",
        });
        for (const name of ["content-length", "content-range", "accept-ranges"]) {
          const value = result.headers.get(name);
          if (value !== null) headers.set(name, value);
        }
        return new Response(result.body, { status: result.status, headers });
      }
      return new Response(null, {
        status: 307,
        headers: {
          Location: await privateVideoUrl(detail.storageKey),
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    const file = path.join(getUploadDir(), detail.storageKey);
    const info = await stat(file);
    const range = videoRange(req.headers.get("range"), info.size);
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${info.size}` },
      });
    const headers = new Headers({
      "Content-Type": file.endsWith("webm") ? "video/webm" : "video/mp4",
      "Content-Length": String(range.end - range.start + 1),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.headers.has("range"))
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
    return new Response(Readable.toWeb(createReadStream(file, range)) as ReadableStream, {
      status: req.headers.has("range") ? 206 : 200,
      headers,
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
