import VideoPicker from "./video-picker";
export const dynamic = "force-dynamic";
export default function AdminVideosPage() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <a
          href="/admin/video-library"
          className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface-variant hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            arrow_back
          </span>
          返回视频列表
        </a>
      </div>
      <VideoPicker />
    </>
  );
}
