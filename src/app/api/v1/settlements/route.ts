import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// 学生结算单（总纲 5.2）：按周期列出本人结算，学生侧口径。
const STATUS_MAP: Record<string, "PENDING" | "CONFIRMED" | "SETTLED"> = {
  draft: "PENDING",
  confirmed: "CONFIRMED",
  paid: "SETTLED",
};

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const rows = await db.settlement.findMany({
    where: { userId: user.id, party: "student" },
    orderBy: [{ createdAt: "desc" }],
    take: 60,
  });
  const items = rows.map((s) => ({
    id: s.id,
    period: s.period,
    totalStudentCents: s.totalCents,
    orderCount: s.orderCount,
    status: STATUS_MAP[s.status] ?? "PENDING",
    items: [] as { amountCents: number }[],
  }));
  return jsonResponse(ok({ items }));
}
