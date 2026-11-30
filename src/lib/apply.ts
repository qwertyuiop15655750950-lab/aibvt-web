import { parseCreatorTags } from "./influencer-tags";

export interface ApplicationInput {
  city: string;
  track: string;
  contact: string;
  email?: string;
  accountUrl?: string;
  accountName?: string;
  bio?: string;
  recruitId?: string;
  tags?: string[];
}

export function validApplicationContact(value: string) {
  const phone = /^1\d{10}$/;
  const wechat = /^[a-zA-Z][\w-]{5,19}$/;
  const [first, second, ...extra] = value.trim().split(/\s*\/\s*/);
  return second === undefined
    ? phone.test(first) || wechat.test(first) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(first)
    : !extra.length && wechat.test(first) && phone.test(second);
}

export function validApplicationUrl(value: string) {
  try { return new URL(value).protocol === "https:" && /^https:\/\//i.test(value); } catch { return false; }
}

export function validateApplication(data: ApplicationInput): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!data.contact?.trim()) errors.push("联系方式必填");
  if (!data.city?.trim()) errors.push("城市必填");
  if (!data.track?.trim()) errors.push("赛道必填");
  // 达人标签（申请人自选，多选）：至少一个，且必须是 note/camera/live。
  const tags = data.tags ?? [];
  if (tags.length === 0) errors.push("请至少选择一个达人标签");
  else if (parseCreatorTags(tags).length !== new Set(tags).size) errors.push("达人标签不合法");
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push("邮箱格式不正确");
  return { ok: errors.length === 0, errors };
}

export function canSubmitApplication(submissionsInLastHour: number): boolean {
  return submissionsInLastHour < 3;
}
