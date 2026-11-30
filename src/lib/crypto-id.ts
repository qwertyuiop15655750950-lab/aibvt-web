// 身份证号合规处理：加密存储 + 加盐哈希 + 脱敏掩码。
// 合规要求：绝对禁止明文入库。
// - 存储值：AES-256-GCM 加密后的密文（base64：iv + authTag + ciphertext）。
// - idCardHash：SHA-256(盐 + 明文) 十六进制，唯一索引，用于防重复实名校验。
// - 脱敏：前 4 后 4，中间星号（审核完结满 7 天后覆写密文）。
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const AES_ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

// 开发/测试降级常量：仅当 NODE_ENV !== "production" 且未配置环境变量时使用。
// 生产环境严禁落到这两个固定值——否则真实身份证会用公开密钥加密/哈希，等同明文泄露。
const DEV_FALLBACK_KEY = "aibvt-id-card-dev-fallback";
const DEV_FALLBACK_SALT = "aibvt-id-card-hash-salt";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** 从环境变量解析 32 字节加密密钥；容忍 hex/base64/raw 三种形态。生产环境未配置时直接抛错（fail-closed），不做开发降级。 */
function resolveKey(envKey?: string | null): Buffer {
  const raw = envKey ?? process.env.ID_CARD_ENCRYPTION_KEY ?? "";
  if (!raw) {
    if (isProduction()) throw new Error("ID_CARD_ENCRYPTION_KEY 未配置：生产环境禁止使用开发降级密钥加密身份证");
    return createHash("sha256").update(DEV_FALLBACK_KEY).digest();
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  // base64 或任意串：统一 sha256 归一化为 32 字节
  return createHash("sha256").update(raw).digest();
}

export function encryptIdCard(plain: string, key?: string): string {
  const k = resolveKey(key);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(AES_ALGO, k, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptIdCard(token: string, key?: string): string {
  const k = resolveKey(key);
  const buf = Buffer.from(token, "base64");
  if (buf.length < IV_BYTES + TAG_BYTES) throw new Error("身份证密文格式非法");
  const iv = buf.subarray(0, IV_BYTES);
  const tag = buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const enc = buf.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(AES_ALGO, k, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

/** 加盐哈希（用于防重复实名），盐默认取环境变量 ID_CARD_HASH_SALT。生产环境未配置时直接抛错（fail-closed）。 */
export function hashIdCard(plain: string, salt?: string): string {
  const s = salt ?? process.env.ID_CARD_HASH_SALT ?? "";
  if (!s) {
    if (isProduction()) throw new Error("ID_CARD_HASH_SALT 未配置：生产环境禁止使用开发降级盐做实名去重哈希");
    return createHash("sha256").update(`${DEV_FALLBACK_SALT}:${plain}`).digest("hex");
  }
  return createHash("sha256").update(`${s}:${plain}`).digest("hex");
}

/** 脱敏掩码：前 4 后 4，中间星号；长度不足 8 时退化为只保留首尾各 1 位。 */
export function maskIdCard(plain: string): string {
  const s = plain.trim();
  if (s.length <= 8) {
    return s.length <= 2 ? "*".repeat(s.length) : `${s[0]}${"*".repeat(s.length - 2)}${s[s.length - 1]}`;
  }
  return `${s.slice(0, 4)}${"*".repeat(s.length - 8)}${s.slice(-4)}`;
}

/**
 * 把库中存储值还原为可展示文本：
 * - 已是脱敏掩码（含 `*`）→ 原样返回；
 * - 是密文 → 解密；解密失败（旧明文 / 损坏）→ 原样返回，不抛错。
 */
export function revealIdCardNo(stored: string): string {
  if (!stored) return stored;
  if (stored.includes("*")) return stored;
  try {
    return decryptIdCard(stored);
  } catch {
    return stored;
  }
}


// 展示口径：只允许标准掩码，无法识别的旧值不回显。
export function maskStoredIdCard(stored: string): string {
  const value = revealIdCardNo(stored).trim();
  if (/^\d{4}\*{7,10}\d{3}[\dXx]$/.test(value)) return value;
  return /^(\d{15}|\d{17}[\dXx])$/.test(value) ? maskIdCard(value) : "******************";
}

export function redactIdCards(value: string): string;
export function redactIdCards(value: string | null): string | null;
export function redactIdCards(value: string | null) {
  return value?.replace(/(?<!\d)(?:\d{17}[\dXx]|\d{15})(?!\d)/g, maskIdCard) ?? null;
}
