export type Track = "meiye" | "meizhuang" | "lvyou" | "shenghuo";

export interface SeedRow {
  name: string;
  platform: "douyin" | "xiaohongshu";
  track: Track;
  followerText: string | null;
  city: string | null;
  workTitle: string | null;
  workUrl: string | null;
  isDirectLink: boolean;
}

const DIRECT_RE = /(?:douyin\.com\/(?:video|shipin)\/\d+|xiaohongshu\.com\/(?:explore|discovery\/item)\/[0-9a-zA-Z]+)/;

export function isDirectWorkLink(url: string | null | undefined): boolean {
  if (!url) return false;
  return DIRECT_RE.test(url);
}

function extractUrl(cell: string): string | null {
  const m = cell.match(/https?:\/\/[^\s）)]+/);
  return m ? m[0].replace(/[。；,，]+$/, "") : null;
}

export function parseInfluencerMarkdown(text: string, track: Track): SeedRow[] {
  const rows: SeedRow[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) continue;
    const cells = trimmed.split("|").map((c) => c.trim()).filter((c, i, a) => !(i === 0 || i === a.length - 1));
    if (cells.length < 7) continue;
    if (!/^\d+$/.test(cells[0])) continue;
    if (cells[1].includes("---")) continue;
    const [, name, platformRaw, followerRaw, cityRaw, workTitle, workUrlRaw] = cells;
    const platform = platformRaw === "抖音" ? "douyin" : "xiaohongshu";
    const followerText = followerRaw || null;
    const city = !cityRaw || cityRaw === "未公开" || cityRaw === "未查到" ? null : cityRaw;
    const workUrl = extractUrl(workUrlRaw);
    rows.push({
      name,
      platform,
      track,
      followerText: followerText && followerText.trim() ? followerText.trim() : null,
      city,
      workTitle: workTitle && !/未核实|App 内补/.test(workTitle) ? workTitle : workTitle || null,
      workUrl,
      isDirectLink: isDirectWorkLink(workUrl),
    });
  }
  return rows;
}

export interface SeedReport {
  total: number;
  imported: number;
  skippedNoFollower: SeedRow[];
  duplicates: SeedRow[];
  direct: number;
  needsReview: number;
  perTrack: Record<Track, number>;
}

export function reconcileSeed(rows: SeedRow[]): SeedReport {
  const perTrack: Record<Track, number> = { meiye: 0, meizhuang: 0, lvyou: 0, shenghuo: 0 };
  const seen = new Set<string>();
  const duplicates: SeedRow[] = [];
  const skippedNoFollower: SeedRow[] = [];
  let imported = 0;
  let direct = 0;
  for (const r of rows) {
    perTrack[r.track] += 1;
    if (!r.followerText) {
      skippedNoFollower.push(r);
      continue;
    }
    const key = `${r.name}|${r.platform}|${r.track}`;
    if (seen.has(key)) {
      duplicates.push(r);
      continue;
    }
    seen.add(key);
    imported += 1;
    if (r.isDirectLink) direct += 1;
  }
  return {
    total: rows.length,
    imported,
    skippedNoFollower,
    duplicates,
    direct,
    needsReview: imported - direct,
    perTrack,
  };
}
