import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const unauthorized = () => jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
const unavailable = () =>
  jsonResponse(fail("课程或课时不存在或未发布", ApiErrorCode.NOT_FOUND), 404);
const retry = () => jsonResponse(fail("学习状态同步失败，请重试", ApiErrorCode.INTERNAL), 503);
const patch = z
  .object({
    lessonId: z.string().min(1).max(100),
    note: z.string().max(5000).optional(),
    noteHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    completed: z.literal(true).optional(),
    importNote: z.literal(true).optional(),
  })
  .strict()
  .refine((data) =>
    data.importNote
      ? data.note !== undefined && !data.completed && !data.noteHash
      : data.note === undefined
        ? !!data.completed && !data.noteHash
        : !!data.noteHash,
  );
const select = { lessonId: true, note: true, completed: true } as const;
const version = (note: string | null) =>
  createHash("sha256").update(JSON.stringify(note)).digest("hex");
const learningState = (row: { lessonId: string; note: string | null; completed: boolean }) => ({
  ...row,
  noteHash: version(row.note),
});

export async function GET(req: Request, { params }: Context) {
  try {
    const user = await activeApiUser(req);
    if (!user) return unauthorized();
    const { id } = await params;
    const course = await db.course.findFirst({
      where: { id, status: "published" },
      select: { lessons: { select: { id: true, states: { where: { userId: user.id }, select } } } },
    });
    if (!course) return unavailable();
    return jsonResponse(
      ok({
        items: course.lessons.map(({ id, states }) =>
          learningState(states[0] ?? { lessonId: id, note: null, completed: false }),
        ),
      }),
    );
  } catch {
    return retry();
  }
}

export async function PATCH(req: Request, { params }: Context) {
  try {
    const user = await activeApiUser(req);
    if (!user) return unauthorized();
    const parsed = patch.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse(fail("学习状态格式错误"), 400);
    const { id } = await params;
    const { lessonId, importNote, noteHash, ...data } = parsed.data;
    const key = { userId: user.id, lessonId };
    const row = await db.$transaction(async (tx) => {
      const lesson = await tx.lesson.findFirst({
        where: { id: lessonId, courseId: id, course: { status: "published" } },
        select: { id: true },
      });
      if (!lesson) return null;
      await tx.lessonState.createMany({ data: key, skipDuplicates: true });
      const read = () =>
        tx.lessonState.findUniqueOrThrow({ where: { userId_lessonId: key }, select });
      // Import only if the account has never saved a cloud note (an empty string is a saved deletion).
      let noteFilter: { note?: string | null } = importNote ? { note: null } : {};
      if (noteHash) {
        const current = await read();
        // The same content may be retried after the save response was lost.
        if (version(current.note) !== noteHash && current.note !== data.note)
          return "conflict" as const;
        noteFilter = { note: current.note };
      }
      const { count } = await tx.lessonState.updateMany({ where: { ...key, ...noteFilter }, data });
      if (noteHash && !count) return "conflict" as const;
      return read();
    });
    if (row === "conflict")
      return jsonResponse(fail("笔记已在其他会话更新，请先核对云端笔记"), 409);
    return row ? jsonResponse(ok(learningState(row))) : unavailable();
  } catch {
    return retry();
  }
}
