import { parseFanCount, tierOf } from "./influencer-tier";
import { publicText } from "./content-guard";
import { redactIdCards } from "./crypto-id";

export interface InfluencerRow {
  name: string;
  platform: string;
  track: string;
  city: string | null;
  followerText: string | null;
  fansCount?: number | null;
  workTitle: string | null;
  workUrl: string | null;
  isDirectLink: boolean;
  tags?: string[];
}

export interface InfluencerView {
  name: string;
  platform: string;
  track: string;
  city: string | null;
  fansDisplay: string | null;
  tier?: ReturnType<typeof tierOf> | null;
  workTitle: string | null;
  hasSource: boolean;
  sourceUrl: string | null;
  tags: string[];
}

export function publicInfluencerText(row: InfluencerRow) {
  const count = redactIdCards(row.followerText)?.trim();
  const fansCount =
    row.fansCount != null && Number.isSafeInteger(row.fansCount) && row.fansCount >= 0
      ? row.fansCount
      : count && /^(?:\d[\d,.]*\s*[万千wWkK亿]?\+?)$/.test(count)
        ? parseFanCount(count)
        : null;
  return {
    fansCount,
    tier: fansCount === null ? null : tierOf(fansCount).id,
    name: publicText(row.name),
    city: publicText(row.city),
    workTitle: publicText(row.workTitle),
    // 粉丝快照与素人资格独立：这里不按数字划档或改变公开资格。
    followerText: count && /^(?:\d[\d,.]*\s*[万千wWkK亿]?\+?|未公开)$/.test(count) ? count : null,
  };
}

// 达人卡片视图：只有“直链”（isDirectLink）才可点进来源页；
// 未核实的代表作链接不展示（前台不外泄内部备注），卡片显示“主页链接待 App 内补”。
export function influencerCardView(row: InfluencerRow): InfluencerView {
  const hasSource = row.isDirectLink && !!row.workUrl;
  const shown = publicInfluencerText(row);
  return {
    name: shown.name,
    platform: row.platform,
    track: row.track,
    city: shown.city,
    fansDisplay: shown.followerText,
    tier: shown.fansCount === null ? null : tierOf(shown.fansCount),
    workTitle: shown.workTitle,
    hasSource,
    sourceUrl: hasSource ? row.workUrl : null,
    tags: row.tags ?? [],
  };
}
