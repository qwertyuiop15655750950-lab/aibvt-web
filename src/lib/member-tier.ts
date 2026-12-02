// 代理会员等级（总纲 6.7，2026-11-19 定，纳入开发）：蓝V/黄V/红V，年费 + 保证金 + 分级权益。
// 商家收费「仅设置位」：金额不定版、不启用实际收费，定版后再打开。金额单位「分」。

export type AgentTierId = "blue" | "yellow" | "red";

export interface AgentTierDef {
  id: AgentTierId;
  name: string;
  depositCents: number; // 保证金
  annualFeeCents: number; // 年费
  benefits: readonly string[]; // 权益清单（含上一级，由高到低继承）
}

// 权益逐级继承：黄V ⊃ 蓝V，红V ⊃ 黄V。
export const AGENT_TIERS: readonly AgentTierDef[] = [
  {
    id: "blue",
    name: "蓝V",
    depositCents: 100000,
    annualFeeCents: 20000,
    benefits: ["发布招募公告（充值扣款）"],
  },
  {
    id: "yellow",
    name: "黄V",
    depositCents: 300000,
    annualFeeCents: 60000,
    benefits: ["发布招募公告（充值扣款）", "达人库浏览（脱敏、无联系方式）", "定向邀约"],
  },
  {
    id: "red",
    name: "红V",
    depositCents: 500000,
    annualFeeCents: 100000,
    benefits: [
      "发布招募公告（充值扣款）",
      "达人库浏览（脱敏、无联系方式）",
      "定向邀约",
      "招聘全功能",
      "人气达人专区与高级筛选",
      "活动联合发起",
      "数据报表",
      "专属对接",
    ],
  },
];

export function agentTier(id: AgentTierId): AgentTierDef {
  const tier = AGENT_TIERS.find((t) => t.id === id);
  if (!tier) throw new Error(`非法代理会员等级：${String(id)}`);
  return tier;
}

// 商家收费设置位（总纲 6.7：仅后台可配置，不定版、不启用）。
export const MERCHANT_FEE_SETTING = {
  annualFeeCents: 36500, // 年费 365 元（设想值，未定版）
  depositTierOptionsCents: [200000, 500000], // 保证金 2000 / 5000 两档（未选定）
} as const;

export function canInviteAtTier(tier: string | null): boolean {
  return tier === "yellow" || tier === "red";
}
