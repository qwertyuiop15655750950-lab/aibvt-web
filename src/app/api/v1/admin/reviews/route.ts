import { z } from "zod";
import { revalidatePath } from "next/cache";
import { reviewVerification } from "@/actions/verification";
import { activeApiUser } from "@/lib/api-user";
import { redactIdCards } from "@/lib/crypto-id";
import { fail, ok } from "@/lib/api-response";
import { roleAllowed } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { reviewApplication } from "@/lib/review";
import { verificationFile, verificationRows } from "@/lib/verification-review-view";
import { privateJson, forbidden } from "@/lib/workbench-access";
import { reviewWorkbenchContent } from "@/lib/workbench-review";

export const dynamic = "force-dynamic";

async function admin(req: Request) {
  const user = await activeApiUser(req);
  return user && roleAllowed(user.role, "admin") ? user : null;
}

export async function GET(req: Request) {
  if (!(await admin(req))) return forbidden();
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind");
  const id = params.get("id");
  const file = params.get("file");
  if (file) return kind === "identity" && id ? verificationFile({ id }, file) : forbidden();
  const page = { orderBy: { createdAt: "asc" as const }, take: 50 };
  if (kind === "identity")
    return privateJson(ok({ items: await verificationRows({ status: "pending" }) }));
  if (kind === "application") {
    const rows = await db.application.findMany({
      ...page,
      where: { status: { in: ["pending", "needs_info"] } },
      select: {
        id: true,
        status: true,
        accountName: true,
        accountUrl: true,
        city: true,
        track: true,
        bio: true,
        contact: true,
        recruit: { select: { title: true } },
        reviewNote: true,
      },
    });
    return privateJson(
      ok({
        items: rows.map((row) => ({
          ...row,
          accountName: redactIdCards(row.accountName),
          city: redactIdCards(row.city),
          bio: redactIdCards(row.bio),
          contact: redactIdCards(row.contact),
          reviewNote: redactIdCards(row.reviewNote),
        })),
      }),
    );
  }
  if (kind === "course")
    return privateJson(
      ok({
        items: await db.course.findMany({
          ...page,
          where: { status: "draft", reviewStatus: "pending" },
          select: {
            id: true,
            title: true,
            summary: true,
            lessons: {
              orderBy: { order: "asc" },
              select: { id: true, title: true, videoUrl: true },
            },
          },
        }),
      }),
    );
  if (kind === "job")
    return privateJson(
      ok({
        items: await db.job.findMany({
          ...page,
          where: { status: "draft", reviewStatus: "pending" },
          select: {
            id: true,
            title: true,
            location: true,
            requirements: true,
            applyMethod: true,
            headcount: true,
            hourlyPay: true,
            monthlyPay: true,
          },
        }),
      }),
    );
  return privateJson(fail("审核类别无效"), 400);
}

const input = z
  .object({
    kind: z.enum(["identity", "application", "course", "job"]),
    id: z.string().min(1).max(100),
    decision: z.enum(["approved", "rejected", "needs_info"]),
    note: z.string().trim().max(500).optional(),
    slot: z.enum(["camera", "live", "note", "amateur"]).optional(),
  })
  .strict();

export async function PATCH(req: Request) {
  const actor = await admin(req);
  if (!actor) return forbidden();
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return privateJson(fail("请求格式错误"), 400);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return privateJson(fail("审核参数错误"), 400);
  const { kind, id, decision, note, slot } = parsed.data;
  if (decision !== "approved" && !note) return privateJson(fail("请填写审核说明"), 400);
  if (kind === "identity") {
    const result = await reviewVerification(id, decision, note, actor.id);
    if (result.forbidden) return forbidden();
    if (!result.ok) return privateJson(fail(result.error ?? "审核失败"), 400);
  } else if (kind === "application") {
    try {
      const result = await reviewApplication(db, id, decision, note, actor.id, slot);
      revalidatePath("/influencers");
      revalidatePath("/recruits");
      if (result.recruitId) revalidatePath(`/recruits/${result.recruitId}`);
      revalidatePath("/");
      return privateJson(
        ok({
          status: result.status,
          note: redactIdCards(typeof result.reviewNote === "string" ? result.reviewNote : null),
        }),
      );
    } catch (error) {
      const message =
        error instanceof Error && !error.message.includes("Prisma") ? error.message : "审核失败";
      return privateJson(fail(message), 400);
    }
  } else {
    if (decision === "needs_info") return privateJson(fail("课程与岗位仅可通过或驳回"), 400);
    if (!(await reviewWorkbenchContent(kind, id, decision, actor.id, note))) {
      return privateJson(fail("审核未生效：请确认状态、主体认证与课程视频"), 409);
    }
    revalidatePath(kind === "job" ? "/jobs" : "/courses");
    if (kind === "course") revalidatePath(`/courses/${id}`);
    revalidatePath("/");
  }
  return privateJson(ok({ status: decision }));
}
