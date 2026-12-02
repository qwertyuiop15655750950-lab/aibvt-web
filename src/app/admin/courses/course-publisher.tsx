"use client";

// 仿创作平台发布页：大块拖拽/点击上传封面，分类做成可选胶囊，提交时显示进度。
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const inputCls = "w-full rounded-xl border px-3 py-2 text-sm";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="rounded-full bg-[#ff2442] px-5 py-2 text-sm text-white disabled:opacity-60"
    >
      {pending ? "保存中…" : "保存课程，下一步添加课时"}
    </button>
  );
}

export default function CoursePublisher({
  action,
  categories,
  samples = [],
}: {
  action: (formData: FormData) => Promise<void>;
  categories: { id: string; name: string }[];
  samples?: { id: string; title: string }[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [dragging, setDragging] = useState(false);
  const [categoryId, setCategoryId] = useState("");

  function accept(file: File | undefined | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("封面只支持 jpg / png / webp");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("封面不得超过 5MB");
      return;
    }
    setPreview(URL.createObjectURL(file));
    setFileName(file.name);
  }

  return (
    <form action={action} className="mt-4 space-y-4 rounded-2xl border p-4">
      <p className="text-sm text-neutral-600">
        填写标题、选择分类即可保存。封面与其他信息可稍后补充；此处仅上传封面，不上传视频。
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file && inputRef.current) {
            const dt = new DataTransfer();
            dt.items.add(file);
            inputRef.current.files = dt.files;
          }
          accept(file);
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition ${
          dragging ? "border-[#ff2442] bg-[#fff5f6]" : "border-neutral-300 bg-neutral-50"
        }`}
        style={{ minHeight: 96 }}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="封面预览" className="max-h-[120px] w-auto object-contain" />
        ) : (
          <div className="p-6 text-center">
            <p className="text-3xl">⬆️</p>
            <p className="mt-2 text-sm font-medium">点击上传封面，或把图片拖进来</p>
            <p className="mt-1 text-xs text-neutral-500">jpg / png / webp，不超过 5MB</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        name="cover"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => accept(e.target.files?.[0])}
      />
      {fileName && <p className="text-xs text-neutral-500">已选择：{fileName}</p>}

      <input name="title" required placeholder="课程标题" className={inputCls} />
      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm text-neutral-600">课程简介（选填）</summary>
        <textarea name="summary" placeholder="课程简介" rows={2} className={`${inputCls} mt-2`} />
      </details>

      <div>
        <p className="mb-2 text-sm text-neutral-600">选择大类 *</p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <label
              key={c.id}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm ${
                categoryId === c.id
                  ? "border-[#ff2442] bg-[#ff2442] text-white"
                  : "border-neutral-300 text-neutral-700"
              }`}
            >
              <input
                type="radio"
                name="categoryId"
                value={c.id}
                required
                className="sr-only"
                checked={categoryId === c.id}
                onChange={() => setCategoryId(c.id)}
              />
              {c.name}
            </label>
          ))}
          {categories.length === 0 && (
            <p className="text-xs text-neutral-400">请先在分类里创建课程大类</p>
          )}
        </div>
      </div>

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer select-none text-sm text-neutral-600">
          更多设置（难度、来源、讲师、时长，可选）
        </summary>
        <div className="mt-3 space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <select name="difficulty" defaultValue="beginner" className={inputCls}>
              <option value="beginner">新手</option>
              <option value="intermediate">进阶</option>
              <option value="advanced">高阶</option>
            </select>
            <select name="source" defaultValue="owned" className={inputCls}>
              <option value="owned">自有</option>
              <option value="external">外链</option>
              <option value="licensed">授权</option>
            </select>
          </div>

          <input name="teacher" placeholder="讲师（选填）" className={inputCls} />
          <input name="sourceUrl" placeholder="原平台播放链接（外链课必填）" className={inputCls} />
          <input
            name="durationMin"
            type="number"
            min={0}
            placeholder="时长（分钟，选填）"
            className={inputCls}
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isSample" /> 标记为示例条目
          </label>

          {samples.length > 0 && (
            <div>
              <p className="mb-1 text-sm text-neutral-500">正式替换示例（选填）</p>
              <select name="replaceSampleId" defaultValue="" className={inputCls}>
                <option value="">不替换</option>
                {samples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </details>

      <SubmitButton />
    </form>
  );
}
