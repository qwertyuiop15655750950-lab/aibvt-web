import { db } from "@/lib/db";
import CourseAttachForm from "../videos/course-attach-form";
export const dynamic = "force-dynamic";

export default async function AdminVideoLibraryPage() {
  let videos: { id: string; title: string; size: number }[] = [];
  let error = false;
  let courses: { id: string; title: string; status: string }[] = [];
  try {
    const records = await db.auditLog.findMany({
      where: { action: "video.upload", targetType: "video" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    courses = await db.course.findMany({
      where: { status: { in: ["draft", "published"] } },
      select: { id: true, title: true, status: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    videos = records.flatMap((record) => {
      try {
        const value = JSON.parse(record.detail || "null");
        return value && typeof value.title === "string" && typeof value.size === "number"
          ? [{ id: record.targetId, title: value.title, size: value.size }]
          : [];
      } catch {
        return [];
      }
    });
  } catch {
    error = true;
  }
  return (
    <section id="video-library" className="flex flex-col gap-gutter-lg">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-headline-md">视频素材库</h2>
        <a
          href="/admin/videos"
          className="px-gutter-md py-gutter-sm bg-primary text-on-primary rounded font-label text-label-lg"
        >
          上传视频
        </a>
      </div>

      <h2 className="mt-8 text-lg font-semibold">最近上传的视频（最多50条）</h2>
      {error && (
        <p role="alert" className="text-red-600">
          素材读取失败，请恢复数据库连接后刷新
        </p>
      )}
      {!error && !videos.length && <p className="mt-3 text-neutral-500">还没有上传的视频</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {videos.map((video) => (
          <article
            key={video.id}
            className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg"
          >
            <h3 className="font-medium">{video.title}</h3>
            <p className="text-sm text-neutral-500">
              {(video.size / 1024 ** 2).toFixed(1)} MB · 管理员预览素材
            </p>
            <video
              controls
              preload="none"
              className="mt-3 w-full rounded"
              src={`/api/v1/admin/videos/${video.id}`}
            />
            <details className="mt-3">
              <summary className="cursor-pointer">添加到课程</summary>
              <CourseAttachForm videoId={video.id} title={video.title} courses={courses} />
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
