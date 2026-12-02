import { db } from "@/lib/db";
import { verifiedAccount } from "@/lib/workbench-access";

export async function reviewWorkbenchContent(
  kind: "course" | "job",
  id: string,
  decision: "approved" | "rejected",
  actorId: string,
  note?: string,
) {
  if (decision === "rejected" && !note?.trim()) return false;
  const where = { id, status: "draft" as const, reviewStatus: "pending" as const, isSample: false };
  const approved = decision === "approved";
  const data = {
    reviewStatus: decision,
    reviewNote: note || null,
    status: approved ? ("published" as const) : ("draft" as const),
  };
  return db.$transaction(async (tx) => {
    const result =
      kind === "course"
        ? await tx.course.updateMany({
            where: {
              ...where,
              ...(approved
                ? {
                    owner: { is: verifiedAccount("creator") },
                    lessons: { some: { videoUrl: { startsWith: "/api/v1/admin/videos/" } } },
                  }
                : {}),
            },
            data,
          })
        : await tx.job.updateMany({
            where: {
              ...where,
              ...(approved ? { owner: { is: verifiedAccount("merchant") } } : {}),
            },
            data: { ...data, publishedAt: approved ? new Date() : null },
          });
    if (!result.count) return false;
    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: `${kind}.review`,
        targetType: kind,
        targetId: id,
        detail: decision,
      },
    });
    return true;
  });
}
