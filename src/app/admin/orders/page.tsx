import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { advanceOrder, generateMonthlySettlements } from "@/lib/order-flow";
import { canTransitionOrder, ORDER_STATUSES } from "@/lib/settlement";

const labels = {
  pending: "待接单",
  in_progress: "执行中",
  awaiting_accept: "待验收",
  settled: "已结算",
  cancelled: "已取消",
};
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  await requireRole("admin");
  const orders = await db.order.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <section>
      <h1>订单结算</h1>
      <form
        action={async (form) => {
          "use server";
          await requireRole("admin");
          await generateMonthlySettlements(String(form.get("period") ?? ""));
          revalidatePath("/admin/orders");
        }}
      >
        <label>
          已结束的月份 <input name="period" type="month" required />
        </label>
        <button type="submit">生成月结单</button>
      </form>
      <ul>
        {orders.map((order) => (
          <li key={order.id}>
            <p>
              {order.id} · {labels[order.status]}
            </p>
            {ORDER_STATUSES.filter((next) => canTransitionOrder(order.status, next)).map((next) => (
              <form
                key={next}
                action={async () => {
                  "use server";
                  await requireRole("admin");
                  if (!(await advanceOrder(order.id, next)))
                    throw new Error("订单状态已变化，请刷新");
                  revalidatePath("/admin/orders");
                }}
              >
                <button type="submit">{labels[next]}</button>
              </form>
            ))}
          </li>
        ))}
      </ul>
      {!orders.length && <p>暂无订单</p>}
    </section>
  );
}
