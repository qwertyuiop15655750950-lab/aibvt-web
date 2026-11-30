// 达人标签（2026-11-12 用户定）：笔记/出镜/直播为多选标签，值与 Recruit 的
// SlotCategory 对齐（note/camera/live，素人 amateur 是单独标记，不进标签组）。
export const CREATOR_TAGS = ["note", "camera", "live"] as const;
export type CreatorTagValue = (typeof CREATOR_TAGS)[number];

/** 只留合法标签、去重、按 note/camera/live 固定顺序返回。 */
export function parseCreatorTags(values: readonly unknown[]): CreatorTagValue[] {
  const seen = new Set(
    values.filter((v): v is CreatorTagValue => typeof v === "string" && (CREATOR_TAGS as readonly string[]).includes(v)),
  );
  return CREATOR_TAGS.filter((t) => seen.has(t));
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 按用户定的比例给一批达人随机分配标签（种子固定，结果可复现）：
 * 50% 只笔记 / 30% 笔记+出镜 / 10% 笔记+出镜+直播 / 10% 只直播。
 * 120 人即 60/36/12/12，筛选命中 笔记 108、出镜 48、直播 24。
 */
export function assignTagsByQuota<T>(ids: readonly T[], seed: number): Map<T, CreatorTagValue[]> {
  const rand = mulberry32(seed);
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const n = shuffled.length;
  const nNote = Math.round(n * 0.5);
  const nNoteCamera = Math.round(n * 0.3);
  const nAll = Math.round(n * 0.1);
  const out = new Map<T, CreatorTagValue[]>();
  shuffled.forEach((id, i) => {
    if (i < nNote) out.set(id, ["note"]);
    else if (i < nNote + nNoteCamera) out.set(id, ["note", "camera"]);
    else if (i < nNote + nNoteCamera + nAll) out.set(id, ["note", "camera", "live"]);
    else out.set(id, ["live"]);
  });
  return out;
}
