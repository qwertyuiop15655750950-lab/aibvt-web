// Verification document storage (Task 2).
// Sensitive files (ID cards, business licenses) live under <cwd>/uploads —
// never under public/. Only the protected admin route serves them.
// UPLOAD_DIR env var overrides the root; default is <process.cwd()>/uploads.
// NOTE: getUploadDir() reads process.env at call time (not module top-level),
// so tests can point it at a temp dir. Never log file contents or paths.
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { deleteObject, getObject, ossEnabled, publicUrl, putObject } from "./oss";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// Short slugs for the Verification *File fields (Task 1).
// Accepts both the short slug ("license") and the full field name ("licenseFile").
export const VERIFICATION_FILE_FIELDS = ["license", "studentCard", "idFront", "idBack"] as const;
export type VerificationFileField = (typeof VERIFICATION_FILE_FIELDS)[number];

function normalizeField(field: string): string {
  return field.endsWith("File") ? field.slice(0, -4) : field;
}

export function getUploadDir(): string {
  return process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads");
}

/** 按文件头魔数判图片类型（不信客户端声明的 MIME）：与声明不符返回 null 应拒绝（2026-11-17 审查建议）。 */
export function sniffImageExt(buf: Uint8Array): "jpg" | "png" | "webp" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return "png";
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return "webp";
  return null;
}

async function validateImage(buf: Buffer, ext: string) {
  if (sniffImageExt(buf) !== ext) throw new Error("文件内容与图片格式不符，请重新选择图片");
  try {
    await sharp(buf, { failOn: "warning" }).resize(1, 1, { fit: "fill" }).toBuffer();
  } catch {
    throw new Error("图片不完整或无法读取，请重新选择图片");
  }
}

/** Resolve a stored relative path to an absolute path inside the upload root; null if it escapes. */
function resolveInsideRoot(relPath: string): string | null {
  const root = path.resolve(getUploadDir());
  const abs = path.resolve(root, relPath);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  return abs;
}

export async function unlinkVerificationFile(relPath: string): Promise<void> {
  const abs = resolveInsideRoot(relPath);
  if (!abs || abs === path.resolve(getUploadDir())) throw new Error("非法文件路径");
  try {
    await unlink(abs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/**
 * Save a verification document. Returns the relative path stored in the
 * Verification *File field, e.g. `verification/<userId>/license-<ts>-<rand>.jpg`.
 * The filename never contains the user-supplied original filename; the
 * extension is derived from the MIME type, not the upload name.
 */
export async function saveVerificationFile(userId: string, field: string, file: File): Promise<string> {
  const ext = ALLOWED_MIME[file.type];
  if (!ext) {
    throw new Error("只接受图片文件（image/jpeg、image/png、image/webp）");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("文件过大，单文件不得超过 5MB");
  }
  const slug = normalizeField(field);
  if (!(VERIFICATION_FILE_FIELDS as readonly string[]).includes(slug)) {
    throw new Error("未知证件字段");
  }
  const safeUser = userId.replace(/[^A-Za-z0-9_-]/g, "_");
  const name = `${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const rel = `verification/${safeUser}/${name}`;
  const abs = resolveInsideRoot(rel);
  if (!abs) throw new Error("非法文件路径");
  const buf = Buffer.from(await file.arrayBuffer());
  await validateImage(buf, ext);
  // 配置了 OSS 就写私有桶；未配置则落本地磁盘（开发/测试）。
  if (ossEnabled()) {
    await putObject("private", rel, buf, file.type);
    return rel;
  }
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return rel;
}

/** Read a stored verification document by its relative path; null if missing or outside the root. */
export async function readVerificationFile(relPath: string): Promise<Buffer | null> {
  if (ossEnabled()) return getObject("private", relPath);
  const abs = resolveInsideRoot(relPath);
  if (!abs) return null;
  try {
    return await readFile(abs);
  } catch {
    return null;
  }
}

/**
 * Best-effort delete of a stored verification document. Returns true if a
 * file was deleted, false if it was already missing or the path escapes
 * the upload root. Never throws — callers use it for cleanup where the
 * original error must not be masked.
 */
export async function deleteVerificationFile(relPath: string): Promise<boolean> {
  if (ossEnabled()) return deleteObject("private", relPath);
  const abs = resolveInsideRoot(relPath);
  if (!abs) return false;
  try {
    await unlink(abs);
    return true;
  } catch {
    return false;
  }
}

/**
 * 通用用户图片（头像、招募封面等）：存到 user/<safeId>/，返回相对路径。
 * 与证件一致：只收 jpg/png/webp、≤5MB、魔数校验，不用原始文件名。
 */
export async function saveUserImage(userId: string, file: File): Promise<string> {
  const ext = ALLOWED_MIME[file.type];
  if (!ext) throw new Error("只接受图片文件（image/jpeg、image/png、image/webp）");
  if (file.size > MAX_FILE_BYTES) throw new Error("文件过大，单文件不得超过 5MB");
  const safeUser = userId.replace(/[^A-Za-z0-9_-]/g, "_");
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const rel = `user/${safeUser}/${name}`;
  const abs = resolveInsideRoot(rel);
  if (!abs) throw new Error("非法文件路径");
  await mkdir(path.dirname(abs), { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  if (sniffImageExt(buf) !== ext) throw new Error("文件内容与图片格式不符，请重新选择图片");
  if (ossEnabled()) {
    await putObject("public", rel, buf, file.type);
    return rel;
  }
  await writeFile(abs, buf);
  return rel;
}

/**
 * 公开可访问的图片（头像、课程封面等）：本地写 public/<dir>/ 并返回 /<dir>/x.ext；
 * 配置了 OSS 则写公开桶并返回直链。目录名只允许字母数字下划线连字符。
 */
export async function savePublicImage(dir: string, ownerId: string, file: File): Promise<string> {
  const safeDir = dir.replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeDir) throw new Error("非法的图片目录");
  const ext = ALLOWED_MIME[file.type];
  if (!ext) throw new Error("只接受图片文件（image/jpeg、image/png、image/webp）");
  if (file.size > MAX_FILE_BYTES) throw new Error("文件过大，单文件不得超过 5MB");
  const buf = Buffer.from(await file.arrayBuffer());
  await validateImage(buf, ext);
  const safeOwner = ownerId.replace(/[^A-Za-z0-9_-]/g, "_");
  const name = `${safeOwner}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  if (ossEnabled()) {
    const key = `${safeDir}/${name}`;
    await putObject("public", key, buf, file.type);
    return publicUrl(key);
  }
  const target = path.join(process.cwd(), "public", safeDir);
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, name), buf);
  return `/${safeDir}/${name}`;
}
