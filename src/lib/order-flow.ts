import { db } from "./db";
import { canTransitionOrder, type OrderStatus } from "./settlement";

export const maxCents = 2_147_483_647;

export async function advanceOrder(id: string, to: OrderStatus) {
  const order = await db.order.findUnique({ where: { id }, select: { status: true } });
  if (!order || !canTransitionOrder(order.status, to)) return false;
  const updated = await db.order.updateMany({
    where: { id, status: order.status },
    data: { status: to, ...(to === "settled" ? { settledAt: new Date() } : {}) },
  });
  return updated.count === 1;
}

function closedMonthRange(period: string, now: Date) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)) throw new Error("月份格式无效");
  const start = new Date(period + "-01T00:00:00+08:00");
  // 全程使用北京时间。UTC 的月份从 0 起，传入 1–12 正好指向下个月。
  const [year, month] = period.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(year, month, 1) - 8 * 60 * 60 * 1000);
  if (nextMonthStart > now) throw new Error("仅可生成已结束月份的结算单");
  return { gte: start, lt: nextMonthStart };
}

export async function generateMonthlySettlements(period: string, now = new Date()) {
  const settledAt = closedMonthRange(period, now);
  return db.$transaction(async (tx) => {
    // 同月份的并发任务依次检查和写入，避免生成重复结算单。
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"settlement:" + period}, 0))`;
    if (await tx.settlement.count({ where: { period } })) return 0;
    const orders = await tx.order.findMany({
      where: { status: "settled", settledAt },
      select: { studentCents: true, platformCents: true, influencer: { select: { userId: true } } },
    });
    if (!orders.length) return 0;
    const totalsByStudent = new Map<string, { orderCount: number; totalCents: number }>();
    let platformTotalCents = 0;
    for (const order of orders) {
      const userId = order.influencer?.userId;
      if (!userId) throw new Error("存在未关联学生的历史订单，请先核对");
      const summary = totalsByStudent.get(userId) ?? { orderCount: 0, totalCents: 0 };
      summary.orderCount++;
      summary.totalCents += order.studentCents;
      totalsByStudent.set(userId, summary);
      platformTotalCents += order.platformCents;
    }
    const studentSettlements = Array.from(totalsByStudent, ([userId, summary]) => ({
      period,
      party: "student" as const,
      userId,
      ...summary,
    }));
    const exceedsLimit = studentSettlements.some((row) => row.totalCents > maxCents);
    if (platformTotalCents > maxCents || exceedsLimit) throw new Error("结算金额超出存储上限");

    const result = await tx.settlement.createMany({
      data: [
        { period, party: "platform", orderCount: orders.length, totalCents: platformTotalCents },
        ...studentSettlements,
      ],
    });
    return result.count;
  });
}
