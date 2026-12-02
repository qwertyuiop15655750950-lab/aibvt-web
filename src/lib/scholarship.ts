// 爆款榜助学金（总纲 6.4）：周榜自动结算，与商单收入是两笔钱、可叠加。
// 条件：笔记原创、保留满 30 天、数据以平台榜单为准。金额单位「分」。

export const SCHOLARSHIP_MIN_PUBLISH_DAYS = 30;

// 名次 → 金额（分）。10 名以外无助学金。
export const SCHOLARSHIP_BY_RANK: Readonly<Record<number, number>> = {
  1: 100000, // 1000 元
  2: 50000, // 500 元
  3: 30000, // 300 元
};

export const SCHOLARSHIP_RANK_4_TO_10 = 10000; // 第 4–10 名各 100 元

export function scholarshipAmount(rank: number): number {
  if (!Number.isSafeInteger(rank) || rank < 1) throw new Error("名次必须为正整数");
  if (rank in SCHOLARSHIP_BY_RANK) return SCHOLARSHIP_BY_RANK[rank];
  if (rank >= 4 && rank <= 10) return SCHOLARSHIP_RANK_4_TO_10;
  return 0;
}

export interface ScholarshipEligibility {
  eligible: boolean;
  reasons: string[];
}

/** 资格校验：原创 + 发布满 30 天；now 可注入便于测试（确定性，时间由外部传入）。 */
export function scholarshipEligible(input: {
  isOriginal: boolean;
  publishedAt: Date;
  now?: Date;
}): ScholarshipEligibility {
  const reasons: string[] = [];
  if (!input.isOriginal) reasons.push("非原创笔记不参与助学金");
  const now = input.now ?? new Date();
  const days = (now.getTime() - input.publishedAt.getTime()) / (24 * 3600 * 1000);
  if (days < SCHOLARSHIP_MIN_PUBLISH_DAYS) reasons.push("发布未满 30 天");
  return { eligible: reasons.length === 0, reasons };
}
