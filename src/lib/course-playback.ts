import { createHmac } from "node:crypto";
import { getJwtSecret, signJwt, verifyJwt } from "./auth-context";

function playbackSecret() {
  const secret = getJwtSecret();
  return secret && createHmac("sha256", secret).update("course-playback:v1").digest("hex");
}

export function uploadedVideoId(url: string | null) {
  if (!url) return;
  try {
    const pathname = new URL(url, "https://course.invalid").pathname;
    return /^\/api\/v1\/admin\/videos\/([0-9a-f-]{36})\/?$/i
      .exec(decodeURIComponent(pathname))?.[1]
      .toLowerCase();
  } catch {
    return undefined;
  }
}

export function issuePlayback(courseId: string, lessonId: string, videoId: string) {
  const secret = playbackSecret();
  return secret ? signJwt({ courseId, lessonId, videoId }, secret, 900) : null;
}

export function validPlayback(token: string, courseId: string, lessonId: string, videoId: string) {
  const secret = playbackSecret();
  if (!secret || token.length > 2048) return false;
  const p = verifyJwt(token, secret);
  return (
    p?.courseId === courseId &&
    p.lessonId === lessonId &&
    p.videoId === videoId &&
    p.reviewer === undefined
  );
}

export function issueReviewPlayback(
  courseId: string,
  lessonId: string,
  videoId: string,
  actorId: string,
) {
  const secret = playbackSecret();
  return secret ? signJwt({ courseId, lessonId, videoId, reviewer: actorId }, secret, 300) : null;
}

export function playbackReviewer(
  token: string,
  courseId: string,
  lessonId: string,
  videoId: string,
) {
  const secret = playbackSecret();
  if (!secret || token.length > 2048) return null;
  const p = verifyJwt(token, secret);
  return p?.courseId === courseId &&
    p.lessonId === lessonId &&
    p.videoId === videoId &&
    typeof p.reviewer === "string"
    ? p.reviewer
    : null;
}
