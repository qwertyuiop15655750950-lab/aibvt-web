import { describe, expect, test } from "vitest";
import { agentTier, AGENT_TIERS, MERCHANT_FEE_SETTING } from "../src/lib/member-tier";

describe("代理会员等级与商家设置位（总纲 6.7）", () => {
  test("三档保证金/年费：蓝 1000/200、黄 3000/600、红 5000/1000 元", () => {
    expect(agentTier("blue")).toMatchObject({ depositCents: 100000, annualFeeCents: 20000 });
    expect(agentTier("yellow")).toMatchObject({ depositCents: 300000, annualFeeCents: 60000 });
    expect(agentTier("red")).toMatchObject({ depositCents: 500000, annualFeeCents: 100000 });
    expect(AGENT_TIERS).toHaveLength(3);
  });

  test("权益逐级继承", () => {
    expect(agentTier("red").benefits).toContain("招聘全功能");
    expect(agentTier("red").benefits).toContain("定向邀约");
    expect(agentTier("blue").benefits).not.toContain("招聘全功能");
    expect(agentTier("yellow").benefits).toContain("定向邀约");
  });

  test("商家收费设置位（设想值，未定版）", () => {
    expect(MERCHANT_FEE_SETTING.annualFeeCents).toBe(36500);
    expect(MERCHANT_FEE_SETTING.depositTierOptionsCents).toEqual([200000, 500000]);
  });

  test("非法等级抛错", () => {
    expect(() => agentTier("green" as never)).toThrow();
  });
});
