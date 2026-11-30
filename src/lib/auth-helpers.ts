import bcrypt from "bcryptjs";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateSignup(email: string, password: string): { ok: boolean; error?: string } {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "邮箱格式不正确" };
  if (password.length < 8) return { ok: false, error: "密码至少 8 位" };
  // bcrypt 在 72 字节处静默截断：超长口令后半段不参与校验，直接拒绝（2026-11-17 审查建议）。
  if (new TextEncoder().encode(password).length > 72) return { ok: false, error: "密码过长，请缩短后重试" };
  return { ok: true };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

type Role = "member" | "agent_admin" | "admin" | "super_admin";
const RANK: Record<Role, number> = { member: 1, agent_admin: 2, admin: 3, super_admin: 4 };

export function roleAllowed(role: string | null | undefined, required: Role): boolean {
  if (!role || !(role in RANK)) return false;
  return RANK[role as Role] >= RANK[required];
}
