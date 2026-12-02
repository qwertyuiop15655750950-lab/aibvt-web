"use client";
import { useActionState, useState } from "react";
import { attachVideoWithFeedback } from "./actions";

export default function CourseAttachForm({
  videoId,
  title,
  courses,
}: {
  videoId: string;
  title: string;
  courses: { id: string; title: string; status: string }[];
}) {
  const [courseId, setCourseId] = useState("");
  const [lessonTitle, setLessonTitle] = useState(title);
  const [state, action, pending] = useActionState(attachVideoWithFeedback, {
    ok: false,
    message: "",
  });
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="videoId" value={videoId} />
      <label className="block">
        选择课程
        <select
          name="courseId"
          required
          disabled={pending || !courses.length}
          className="mt-1 w-full border p-2"
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
        >
          <option value="" disabled>
            请选择课程
          </option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}（{c.status === "draft" ? "草稿" : "已发布"}）
            </option>
          ))}
        </select>
      </label>
      {!courses.length && <p role="status">暂无可关联课程，请先到课程管理创建课程。</p>}
      <label className="block">
        课时标题
        <input
          name="title"
          required
          maxLength={120}
          disabled={pending}
          value={lessonTitle}
          onChange={(e) => setLessonTitle(e.target.value)}
          className="mt-1 w-full border p-2"
        />
      </label>
      {!courseId && !!courses.length && (
        <p className="text-sm text-neutral-500">先选择课程，再保存为课时。</p>
      )}
      <p className="text-xs text-amber-800">关联不会自动发布课程；学生端播放仍需单独验收。</p>
      <button
        disabled={pending || !courseId || !lessonTitle.trim()}
        className="rounded bg-[#BF0029] px-3 py-2 text-white disabled:opacity-50"
      >
        {pending ? "正在保存…" : "保存为课程课时"}
      </button>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "text-green-700" : "text-red-700"}
        >
          {state.message}
          {state.ok && (
            <a href="/admin/courses" className="ml-2 underline">
              查看课程
            </a>
          )}
        </p>
      )}
    </form>
  );
}
