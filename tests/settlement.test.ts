import { describe, expect, test } from "vitest";
import { canTransitionOrder, settleBatch, splitOrder } from "../src/lib/settlement";

describe("订单 95/5 结算（总纲 6.1/6.2）", () => {
  test("50 元订单拆 47.5 / 2.5", () => {
    expect(splitOrder(5000)).toEqual({ totalCents: 5000, studentCents: 4750, platformCents: 250 });
  });

  test("800 元订单拆 760 / 40", () => {
    expect(splitOrder(80000)).toEqual({
      totalCents: 80000,
      studentCents: 76000,
      platformCents: 4000,
    });
  });

  test("9800 元订单拆 9310 / 490", () => {
    expect(splitOrder(980000)).toEqual({
      totalCents: 980000,
      studentCents: 931000,
      platformCents: 49000,
    });
  });

  test("学生 + 平台恒等于总额（任意金额无浮点误差）", () => {
    for (const t of [1, 99, 100, 499, 500, 15000, 80000, 980000]) {
      const s = splitOrder(t);
      expect(s.studentCents + s.platformCents).toBe(t);
    }
  });

  test("批量月度汇总", () => {
    const s = settleBatch([5000, 80000]);
    expect(s.orderCount).toBe(2);
    expect(s.studentCents).toBe(4750 + 76000);
    expect(s.platformCents).toBe(250 + 4000);
  });

  test("状态流转白名单（禁止回退/跳跃）", () => {
    expect(canTransitionOrder("pending", "in_progress")).toBe(true);
    expect(canTransitionOrder("in_progress", "awaiting_accept")).toBe(true);
    expect(canTransitionOrder("awaiting_accept", "settled")).toBe(true);
    expect(canTransitionOrder("settled", "in_progress")).toBe(false);
    expect(canTransitionOrder("pending", "settled")).toBe(false);
    expect(canTransitionOrder("cancelled", "in_progress")).toBe(false);
  });
});
