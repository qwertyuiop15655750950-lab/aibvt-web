// Merchant-owned recruits (Task 5).
// Only an approved merchant (User.memberType === "merchant" AND their
// Verification.status === "approved", re-checked against the DB on every
// call) may create recruits or edit their own. need*/got* headcounts are
// entered manually by the merchant — never auto-computed, never deducted
// from applications — and the numbers shown on the public recruit pages
// are exactly the numbers entered here. got* must not exceed the matching
// need*, except when need is 0 (plan rule: "为 0 的 need 除外").
// NOTE: this module is deliberately NOT "use server" — the core functions
// take a raw userId and are called by the merchant page's server actions
// (which resolve the session user first) and by tests. Same split as
// lib/reviewApplication and actions/verification.
import { db } from "@/lib/db";
import { hasMoneyClaim } from "@/lib/content-guard";

export type RecruitStatusInput = "open" | "closing_soon" | "full";

export interface MerchantRecruitData {
  title: string;
  city: string;
  place: string;
  eventAt: Date | string;
  content?: string;
  needCamera?: number;
  needLive?: number;
  needNote?: number;
  needAmateur?: number;
  gotCamera?: number;
  gotLive?: number;
  gotNote?: number;
  gotAmateur?: number;
  feePerPerson?: number | null;
  status?: RecruitStatusInput;
}

const STATUSES: RecruitStatusInput[] = ["open", "closing_soon", "full"];
const COUNT_KEYS = ["Camera", "Live", "Note", "Amateur"] as const;

type Counts = Record<string, number>;

function countsOf(d: Partial<MerchantRecruitData>): { need: Counts; got: Counts } {
  const need: Counts = {};
  const got: Counts = {};
  for (const k of COUNT_KEYS) {
    need[`need${k}`] = d[`need${k}` as keyof MerchantRecruitData] as number | undefined ?? 0;
    got[`got${k}`] = d[`got${k}` as keyof MerchantRecruitData] as number | undefined ?? 0;
  }
  return { need, got };
}

/** got* must be a non-negative integer and must not exceed the matching need* — unless that need is 0. */
function checkCounts(need: Counts, got: Counts): string | null {
  for (const k of COUNT_KEYS) {
    const n = need[`need${k}`];
    const g = got[`got${k}`];
    if (!Number.isInteger(n) || n < 0 || n > 2147483647) return "需招人数不合法";
    if (!Number.isInteger(g) || g < 0 || g > 2147483647) return "已招人数不合法";
    if (n > 0 && g > n) return "已招人数不得大于需招人数";
  }
  return null;
}

function parseEventAt(v: Date | string | undefined): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === "string" && v.trim()) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Gate: active user + memberType merchant + Verification approved (DB, not session claims). */
async function requireApprovedPublisher(userId: string, kind: "merchant" | "agent"): Promise<{ ok: boolean; error?: string }> {
  if (!userId) return { ok: false, error: "无权限" };
  const user = await db.user.findUnique({ where: { id: userId }, include: { verification: true } }).catch(() => null);
  if (!user) return { ok: false, error: "用户不存在" };
  if (user.status !== "active") return { ok: false, error: "账号已停用" };
  if (user.memberType !== kind || (kind === "agent" && user.role !== "agent_admin")) return { ok: false, error: "当前身份不能管理招募" };
  if (user.verification?.memberType !== kind || user.verification.status !== "approved") {
    return { ok: false, error: "请先完成实名核实，核实通过后可管理招募" };
  }
  return { ok: true };
}

function validateCommon(data: Partial<MerchantRecruitData>, opts: { requireTitle: boolean }): string | null {
  if ([data.title, data.city, data.place, data.content].some((value) => value && hasMoneyClaim(value))) {
    return "金额仅可填写在招募费用栏";
  }
  if (opts.requireTitle) {
    if (!data.title?.trim()) return "招募标题必填";
    if (!data.city?.trim()) return "城市必填";
    if (!data.place?.trim()) return "地点必填";
  } else {
    if (data.title !== undefined && !data.title.trim()) return "招募标题必填";
    if (data.city !== undefined && !data.city.trim()) return "城市必填";
    if (data.place !== undefined && !data.place.trim()) return "地点必填";
  }
  if (data.status !== undefined && !STATUSES.includes(data.status)) return "招募状态不正确";
  if (data.feePerPerson !== undefined && data.feePerPerson !== null) {
    if (!Number.isInteger(data.feePerPerson) || data.feePerPerson < 0 || data.feePerPerson > 2147483647) return "单人费用不合法";
  }
  return null;
}

/**
 * Create a recruit owned by the calling merchant. ownerId is always the
 * caller's own id; isSample is always false (merchant recruits are real).
 * Returns { ok: false, error } when the caller is not an approved merchant
 * or any value fails validation; nothing is written in that case.
 */
export async function createMerchantRecruit(
  userId: string,
  data: MerchantRecruitData,
  kind: "merchant" | "agent" = "merchant",
): Promise<{ ok: boolean; error?: string; id?: string; forbidden?: boolean }> {
  const gate = await requireApprovedPublisher(userId, kind);
  if (!gate.ok) return { ...gate, forbidden: true };
  const common = validateCommon(data, { requireTitle: true });
  if (common) return { ok: false, error: common };
  const eventAt = parseEventAt(data.eventAt);
  if (!eventAt) return { ok: false, error: "活动时间格式不正确" };
  const { need, got } = countsOf(data);
  const countsErr = checkCounts(need, got);
  if (countsErr) return { ok: false, error: countsErr };
  try {
    const row = await db.recruit.create({
      data: {
        title: data.title.trim(),
        city: data.city.trim(),
        place: data.place.trim(),
        eventAt,
        content: data.content ?? "",
        needCamera: need.needCamera,
        gotCamera: got.gotCamera,
        needLive: need.needLive,
        gotLive: got.gotLive,
        needNote: need.needNote,
        gotNote: got.gotNote,
        needAmateur: need.needAmateur,
        gotAmateur: got.gotAmateur,
        feePerPerson: data.feePerPerson ?? null,
        status: data.status ?? "open",
        isSample: false,
        ownerId: userId,
      },
    });
    await db.auditLog.create({
      data: { userId, action: `recruit.${kind}-create`, targetType: "recruit", targetId: row.id },
    }).catch(() => undefined);
    return { ok: true, id: row.id };
  } catch {
    return { ok: false, error: "创建失败，请重试" };
  }
}

/**
 * Update one of the caller's own recruits. Only the whitelisted fields
 * change; ownerId / isSample can never move via this path. Counts are
 * validated against the merged (existing + new) values, so lowering a
 * need below the already-recorded got is rejected too.
 */
export async function updateMerchantRecruit(
  userId: string,
  recruitId: string,
  data: Partial<MerchantRecruitData>,
): Promise<{ ok: boolean; error?: string }> {
  const gate = await requireApprovedPublisher(userId, "merchant");
  if (!gate.ok) return gate;
  const common = validateCommon(data, { requireTitle: false });
  if (common) return { ok: false, error: common };
  if (data.eventAt !== undefined && !parseEventAt(data.eventAt)) {
    return { ok: false, error: "活动时间格式不正确" };
  }
  const existing = await db.recruit.findUnique({ where: { id: recruitId } }).catch(() => null);
  if (!existing) return { ok: false, error: "招募不存在" };
  if (existing.ownerId !== userId) return { ok: false, error: "只能管理自己的招募" };
  // Merge, then validate the merged counts (a need lowered below the
  // existing got must fail just like a got raised above its need).
  const merged: Partial<MerchantRecruitData> = {
    needCamera: existing.needCamera,
    gotCamera: existing.gotCamera,
    needLive: existing.needLive,
    gotLive: existing.gotLive,
    needNote: existing.needNote,
    gotNote: existing.gotNote,
    needAmateur: existing.needAmateur,
    gotAmateur: existing.gotAmateur,
    ...data,
  };
  const { need, got } = countsOf(merged);
  const countsErr = checkCounts(need, got);
  if (countsErr) return { ok: false, error: countsErr };
  try {
    await db.recruit.update({
      where: { id: recruitId },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.city !== undefined ? { city: data.city.trim() } : {}),
        ...(data.place !== undefined ? { place: data.place.trim() } : {}),
        ...(data.eventAt !== undefined ? { eventAt: parseEventAt(data.eventAt)! } : {}),
        ...(data.content !== undefined ? { content: data.content } : {}),
        needCamera: need.needCamera,
        gotCamera: got.gotCamera,
        needLive: need.needLive,
        gotLive: got.gotLive,
        needNote: need.needNote,
        gotNote: got.gotNote,
        needAmateur: need.needAmateur,
        gotAmateur: got.gotAmateur,
        ...(data.feePerPerson !== undefined ? { feePerPerson: data.feePerPerson } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });
    await db.auditLog.create({
      data: { userId, action: "recruit.merchant-update", targetType: "recruit", targetId: recruitId },
    }).catch(() => undefined);
    return { ok: true };
  } catch {
    return { ok: false, error: "保存失败，请重试" };
  }
}
