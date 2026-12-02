import { ok, jsonResponse } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import {
  issuePlayback,
  issueReviewPlayback,
  playbackReviewer,
  uploadedVideoId,
  validPlayback,
} from "@/lib/course-playback";
import { roleAllowed } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { streamUploadedVideo } from "@/lib/video-stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; lessonId: string }> };

const reject = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });

async function lessonVideo(id: string, lessonId: string, preview: boolean) {
  const lesson = await db.lesson.findFirst({
    where: {
      id: lessonId,
      courseId: id,
      course: preview ? { status: "draft", reviewStatus: "pending" } : { status: "published" },
    },
    select: { videoUrl: true },
  });
  return uploadedVideoId(lesson?.videoUrl ?? null);
}

export async function POST(req: Request, { params }: Context) {
  const actor = await activeApiUser(req);
  if (!actor) return reject(401);
  const preview =
    req.headers.get("x-review-preview") === "1" ||
    new URL(req.url).searchParams.get("preview") === "1";
  if (preview && !roleAllowed(actor.role, "admin")) return reject(403);
  const { id, lessonId } = await params;
  const videoId = await lessonVideo(id, lessonId, preview);
  if (!videoId) return reject(403);
  const token = preview
    ? issueReviewPlayback(id, lessonId, videoId, actor.id)
    : issuePlayback(id, lessonId, videoId);
  if (!token) return reject(503);
  const response = jsonResponse(
    ok({
      playbackUrl: `/api/v1/courses/${encodeURIComponent(id)}/playback/${encodeURIComponent(lessonId)}?token=${encodeURIComponent(token)}${preview ? "&preview=1" : ""}`,
    }),
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(req: Request, { params }: Context) {
  const search = new URL(req.url).searchParams;
  const token = search.get("token");
  if (!token) return reject(401);
  const { id, lessonId } = await params;
  const preview = search.get("preview") === "1";
  const videoId = await lessonVideo(id, lessonId, preview);
  if (!videoId) return reject(403);
  if (preview) {
    const reviewer = playbackReviewer(token, id, lessonId, videoId);
    const actor = reviewer
      ? await db.user.findUnique({ where: { id: reviewer }, select: { role: true, status: true } })
      : null;
    if (actor?.status !== "active" || !roleAllowed(actor.role, "admin")) return reject(403);
  } else if (!validPlayback(token, id, lessonId, videoId)) return reject(403);
  return streamUploadedVideo(req, videoId, true);
}
