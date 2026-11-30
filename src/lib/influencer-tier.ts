// 达人分级（总纲 6.3）：按粉丝数自动落档，等级名 + 粉丝区间在网公开展示，收入数字永不上站。
// 铁律（总纲 5.1）：素人等级（0–999 粉）是公开分级定义；Influencer.amateur 布尔是「笔记素人」隐藏标记，
// 两者是不同概念——amateur=true 的达人在所有公开查询仍须排除，与本文件的 tier 落档互不影响。
export type TierId = "amateur" | "tail" | "waist" | "shoulder" | "head";

export interface TierDef {
  id: TierId;
  name: string;
  min: number; // 粉丝下界（含）
  max: number | null; // 粉丝上界（不含），null 表示无上限
  cls: string; // 前端样式钩子（与小程序 lists.js tierOf 的 cls 对齐）
}

// 区间口径（6.3）：0–999 / 1,000–4,999 / 5,000–19,999 / 20,000–99,999 / 100,000 以上。
export const TIERS: readonly TierDef[] = [
  { id: "amateur", name: "素人", min: 0, max: 1000, cls: "tier-0" },
  { id: "tail", name: "尾部达人", min: 1000, max: 5000, cls: "tier-1" },
  { id: "waist", name: "腰部达人", min: 5000, max: 20000, cls: "tier-2" },
  { id: "shoulder", name: "肩部达人", min: 20000, max: 100000, cls: "tier-3" },
  { id: "head", name: "头部达人", min: 100000, max: null, cls: "tier-4" },
];

/** 由粉丝数落档；粉丝数非法时抛错（不在公开路径里静默降级）。 */
export function tierOf(fansCount: number): TierDef {
  if (!Number.isSafeInteger(fansCount) || fansCount < 0) {
    throw new Error("粉丝数非法，无法计算达人等级");
  }
  const tier = TIERS.find((t) => fansCount >= t.min && (t.max === null || fansCount < t.max));
  return tier ?? TIERS[TIERS.length - 1];
}

/** 由 tier id 取等级定义；未知 id 返回 null（用于落库值回读校验）。 */
export function tierById(id: string | null | undefined): TierDef | null {
  if (!id) return null;
  return TIERS.find((t) => t.id === id) ?? null;
}

/**
 * 解析粉丝量文本（如 "75.8万" / "12.3w" / "5000" / "未公开"）为整数粉丝数；
 * 无法解析（含「未公开」等非数字）返回 null，绝不编造数字（总纲红线）。
 * 与小程序 lists.js 的 tierOf 解析口径保持一致。
 */
export function parseFanCount(text: string | null | undefined): number | null {
  if (typeof text !== "string") return null;
  const m = /([\d,.]+)\s*([万千亿wWkK]?)/.exec(text.trim());
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  const unit = m[2];
  let value = n;
  if (unit === "万" || unit === "w" || unit === "W") value *= 10000;
  else if (unit === "千" || unit === "k" || unit === "K") value *= 1000;
  else if (unit === "亿") value *= 100000000;
  const rounded = Math.round(value);
  return Number.isSafeInteger(rounded) && rounded >= 0 ? rounded : null;
}
