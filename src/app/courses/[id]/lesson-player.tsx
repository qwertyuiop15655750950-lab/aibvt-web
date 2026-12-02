"use client";

import { useState } from "react";

export default function LessonPlayer({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function play() {
    setPending(true);
    setError("");
    try {
      const res = await fetch(
        `/api/v1/courses/${encodeURIComponent(courseId)}/playback/${encodeURIComponent(lessonId)}`,
        { method: "POST" },
      );
      if (res.status === 401) {
        setError("请先登录再播放课程视频。");
        return;
      }
      if (!res.ok) throw Error();
      setUrl((await res.json()).data.playbackUrl);
    } catch {
      setError("暂时无法播放，请重试。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {url ? (
        <video
          controls
          preload="metadata"
          src={url}
          onError={() => {
            setUrl("");
            setError("视频加载失败，请重新获取播放授权。");
          }}
        />
      ) : (
        <button type="button" disabled={pending} onClick={play}>
          {pending ? "获取授权中…" : "加载课程视频"}
        </button>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}
