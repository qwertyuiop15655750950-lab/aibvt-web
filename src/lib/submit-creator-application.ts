import type { Prisma, Recruit } from "@prisma/client";
import { canTakeCreatorWork, lockCreator } from "./creator-eligibility";
import { db } from "./db";
import { canApply } from "./recruit";
import { canSubmitApplication } from "./apply";

export async function submitCreatorApplication(data: Prisma.ApplicationUncheckedCreateInput) {
  const { userId, recruitId } = data;
  return db.$transaction(async (tx) => {
    if (userId) await lockCreator(tx, userId);
    if (recruitId) {
      if (!userId) return { error: "identity" } as const;
      // 丢失响应可重试原记录，不受招募关闭或限流影响，但仍须拥有有效协议。
      const existing = await tx.application.findFirst({
        where: { userId, recruitId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (!existing) {
        const [recruit] = await tx.$queryRaw<
          Recruit[]
        >`SELECT * FROM "Recruit" WHERE id = ${recruitId} FOR SHARE`;
        if (!recruit || !canApply(recruit)) return { error: "closed" } as const;
      }
      if (!(await canTakeCreatorWork(tx, userId))) return { error: "identity" } as const;
      if (existing) return { row: existing };
    }
    if (userId || data.email) {
      const recent = await tx.application.count({
        where: {
          ...(userId ? { userId } : { email: data.email }),
          createdAt: { gte: new Date(Date.now() - 3600000) },
        },
      });
      if (!canSubmitApplication(recent)) return { error: "rate" } as const;
    }
    return { row: await tx.application.create({ data }) };
  });
}
