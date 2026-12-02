"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function VideoPicker() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [storage, setStorage] = useState("");
  const xhr = useRef<XMLHttpRequest | null>(null);
  useEffect(() => () => xhr.current?.abort(), []);
  function upload() {
    if (!file || busy || !title.trim()) return;
    const request = new XMLHttpRequest();
    xhr.current = request;
    request.open("POST", "/api/v1/admin/videos");
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.setRequestHeader("X-File-Size", String(file.size));
    request.setRequestHeader("X-Video-Title", encodeURIComponent(title.trim()));
    setBusy(true);
    setError("");
    setSaved(false);
    setProgress(0);
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
    };
    request.onload = () => {
      setBusy(false);
      try {
        const body = JSON.parse(request.responseText);
        if (request.status === 201 && body.code === 0) {
          setStorage(body.data?.storage === "oss" ? "私有存储桶" : "服务器磁盘");
          setSaved(true);
          router.refresh();
        } else setError(body.message || "上传失败");
      } catch {
        setError("上传失败，服务器可能限制了文件大小");
      }
    };
    request.onerror = () => {
      setBusy(false);
      setError("网络中断，请重试");
    };
    request.onabort = () => {
      setBusy(false);
      setError("上传已取消");
    };
    request.send(file);
  }
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  function choose(value?: File) {
    if (!value) return;
    if (busy) return;
    if (
      !/\.(mp4|mov|webm)$/i.test(value.name) ||
      !value.type.startsWith("video/") ||
      !value.size ||
      value.size > 2 * 1024 ** 3
    ) {
      setError("请选择不超过2GB的 MP4、MOV 或 WebM 视频");
      if (input.current) input.current.value = "";
      return;
    }
    setError("");
    setSaved(false);
    setFile(value);
    setTitle(value.name.replace(/\.[^.]+$/, ""));
  }
  const secondary =
    "px-gutter-md py-gutter-sm bg-surface-container text-on-surface border border-outline-variant rounded font-label text-label-lg hover:bg-surface-container-high";
  const primary =
    "inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-primary text-on-primary rounded font-label text-label-lg hover:opacity-90 disabled:opacity-50";
  function reset() {
    xhr.current?.abort();
    setFile(null);
    setSaved(false);
    setError("");
    setProgress(0);
    if (input.current) input.current.value = "";
  }
  return (
    <div className="flex flex-col gap-gutter-lg">
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime,video/webm"
        className="sr-only"
        aria-label="选择视频文件"
        onChange={(e) => choose(e.target.files?.[0])}
      />
      {!file && (
        <section
          id="panel-initial"
          className="bg-surface-container border border-outline-variant rounded-md p-gutter-xl flex flex-col items-center justify-center gap-gutter-lg"
        >
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                input.current?.click();
              }
            }}
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              choose(e.dataTransfer.files[0]);
            }}
            className="w-full min-h-[340px] border-2 border-dashed border-outline-variant hover:border-primary rounded-md bg-surface-container-low flex flex-col items-center justify-center gap-gutter-md p-gutter-xl text-center cursor-pointer transition-colors duration-state-change"
          >
            <div className="w-14 h-14 rounded-full bg-primary-container text-brand-red flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                video_call
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-headline text-headline-md text-on-surface">
                点击上传视频，或拖拽到这里
              </p>
              <p className="font-body text-body-md text-on-surface-variant">
                支持 MP4、MOV、WebM 格式；单文件上限 2GB
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                input.current?.click();
              }}
              className={primary}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                upload_file
              </span>
              选择视频
            </button>
          </div>
          <div className="w-full flex items-start gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant">
            <span
              className="material-symbols-outlined text-title-lg text-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              info
            </span>
            <p className="font-body text-body-md text-on-surface-variant">
              上传视频仅保存至平台素材库，不会自动发布课程。选定视频后再填写标题，上传后可关联课程。
            </p>
          </div>
        </section>
      )}
      {file && !busy && !saved && (
        <section
          id="panel-selected"
          className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start pb-gutter-lg border-b border-outline-variant">
            <div className="md:col-span-5 relative rounded overflow-hidden border border-outline-variant bg-on-surface">
              {url && (
                <video
                  src={url}
                  controls
                  preload="metadata"
                  className="w-full aspect-video object-contain"
                />
              )}
            </div>
            <div className="md:col-span-7 flex flex-col justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm">
                  <span className="px-gutter-sm py-gutter-xs rounded-sm bg-info-container text-on-info-container font-label text-label-md">
                    已就绪
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {(file.size / 1024 ** 2).toFixed(1)} MB
                  </span>
                </div>
                <p className="font-body text-body-lg text-on-surface break-all">{file.name}</p>
                <p className="font-body text-body-md text-on-surface-variant">
                  上传后将保存在视频素材库，可在课程管理中随时引用。
                </p>
              </div>
              <div>
                <button type="button" onClick={() => input.current?.click()} className={secondary}>
                  更换视频
                </button>
              </div>
            </div>
          </div>
          <form
            className="flex flex-col gap-gutter-md"
            onSubmit={(e) => {
              e.preventDefault();
              upload();
            }}
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                视频标题 <span className="text-primary">*</span>
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={120}
                placeholder="请输入视频标题，默认由文件名生成"
                className="w-full px-gutter-md py-gutter-sm bg-surface-container border border-outline-variant rounded font-body text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <span className="font-label text-label-md text-on-surface-variant">
                默认由文件名自动生成，可直接修改
              </span>
            </label>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button type="button" onClick={reset} className={secondary}>
                取消
              </button>
              <button type="submit" disabled={!title.trim()} className={primary}>
                {error ? "重试上传" : "开始上传视频"}
              </button>
            </div>
          </form>
        </section>
      )}
      {error && (
        <section
          id="panel-failed"
          role="alert"
          className="bg-surface-container border border-error rounded-md p-gutter-xl flex items-start gap-gutter-md"
        >
          <span className="material-symbols-outlined text-error" aria-hidden="true">
            error
          </span>
          <div>
            <h2 className="font-headline text-title-lg">视频上传失败</h2>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
          </div>
        </section>
      )}
      {busy && (
        <section
          id="panel-uploading"
          className="bg-surface-container border border-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-title-md text-on-surface">{title}</span>
              <p role="status" className="font-mono text-mono-sm text-on-surface-variant">
                {progress}% ·{" "}
                {progress === 100
                  ? "传输完成，服务器正在校验并保存，请勿关闭页面"
                  : "传输中，请勿关闭页面"}
              </p>
            </div>
            <button type="button" onClick={() => xhr.current?.abort()} className={secondary}>
              取消上传
            </button>
          </div>
          <div
            className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden"
            role="progressbar"
            aria-label="上传进度"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-primary rounded-full" style={{ width: `${progress}%` }} />
          </div>
        </section>
      )}
      {saved && (
        <section
          id="panel-success"
          className="bg-surface-container border border-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex items-start gap-gutter-md">
            <span
              className="material-symbols-outlined text-headline-lg text-success"
              aria-hidden="true"
            >
              check_circle
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md">视频已上传</h2>
              <p role="status" className="font-body text-body-md text-on-surface-variant">
                视频“{title}”已保存至{storage}。当前尚未关联课程，也不会自动对外发布。
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <a href="/admin/video-library" className={primary}>
              查看视频
            </a>
            <button type="button" onClick={reset} className={secondary}>
              继续上传
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
