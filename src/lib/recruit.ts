export interface RecruitCounts {
  needCamera: number;
  gotCamera: number;
  needLive: number;
  gotLive: number;
  needNote: number;
  gotNote: number;
  needAmateur: number;
  gotAmateur: number;
  status: "open" | "closing_soon" | "full";
  feePerPerson?: number | null;
}

export function recruitSummary(r: RecruitCounts) {
  const clamp = (got: number, need: number) => Math.max(0, Math.min(got, need));
  const remaining = {
    camera: Math.max(0, r.needCamera - r.gotCamera),
    live: Math.max(0, r.needLive - r.gotLive),
    note: Math.max(0, r.needNote - r.gotNote),
    amateur: Math.max(0, r.needAmateur - r.gotAmateur),
  };
  const totalNeed = r.needCamera + r.needLive + r.needNote + r.needAmateur;
  const totalGot = clamp(r.gotCamera, r.needCamera) + clamp(r.gotLive, r.needLive) + clamp(r.gotNote, r.needNote) + clamp(r.gotAmateur, r.needAmateur);
  const isFull = totalNeed > 0 && totalGot >= totalNeed;
  return { remaining, totalNeed, totalGot, isFull, feePerPerson: r.feePerPerson ?? null };
}

export function canApply(r: RecruitCounts): boolean {
  if (r.status === "full") return false;
  if (r.status !== "open" && r.status !== "closing_soon") return false;
  return !recruitSummary(r).isFull;
}
