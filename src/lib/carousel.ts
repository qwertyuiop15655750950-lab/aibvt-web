// 首页 Hero 轮播（2026-11-10）：纯逻辑，可注入 fake db 做单元测试。
// 种子只要 2 张校园合影；slide-1 红底横幅不要进轮播。
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { sniffImageExt } from "./uploads";
import path from "node:path";

export const MAX_ACTIVE_SLIDES = 5;
export const MAX_CAROUSEL_FILE_BYTES = 5 * 1024 * 1024;

export const CAROUSEL_SEED_SLIDES = [
  { imageUrl: "/carousel/slide-2-campus-1.png", alt: "校园合影", sort: 1 },
  { imageUrl: "/carousel/slide-3-campus-2.jpeg", alt: "校园合影", sort: 2 },
];

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function getCarouselDir(): string {
  return process.env.CAROUSEL_DIR ?? path.join(process.cwd(), "public", "carousel");
}

export function validateCarouselFile(file: { type: string; size: number }): "jpg" | "png" | "webp" {
  const ext = ALLOWED_MIME[file.type];
  if (!ext) throw new Error("只接受图片文件（image/jpeg、image/png、image/webp）");
  if (file.size > MAX_CAROUSEL_FILE_BYTES) throw new Error("文件过大，单文件不得超过 5MB");
  return ext as "jpg" | "png" | "webp";
}

export interface CarouselDb {
  carouselSlide: {
    findMany: (args: Record<string, unknown>) => Promise<unknown[]>;
    count: (args: Record<string, unknown>) => Promise<number>;
    findUnique: (args: Record<string, unknown>) => Promise<{ isActive: boolean } | null>;
  };
}

/** 启用前校验：已启用达上限时拒绝；已启用的自身续启用放行。 */
export async function assertCanActivate(db: CarouselDb, excludeId?: string): Promise<void> {
  if (excludeId) {
    const self = await db.carouselSlide.findUnique({ where: { id: excludeId } });
    if (self?.isActive) return;
  }
  const n = await db.carouselSlide.count({ where: { isActive: true } });
  if (n >= MAX_ACTIVE_SLIDES) throw new Error("最多启用 5 张轮播图");
}

export async function getActiveCarouselSlides(db: CarouselDb): Promise<unknown[]> {
  return db.carouselSlide.findMany({ where: { isActive: true }, orderBy: { sort: "asc" }, take: 5 });
}

/** 存轮播图到 public/carousel/，返回公开 URL；文件名安全随机，不用原文件名。 */
export async function saveCarouselFile(file: File): Promise<string> {
  const ext = validateCarouselFile(file);
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const dir = getCarouselDir();
  await mkdir(dir, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  if (sniffImageExt(buf) !== ext) {
    throw new Error("文件内容与图片格式不符，请重新选择图片");
  }
  await writeFile(path.join(dir, name), buf);
  return `/carousel/${name}`;
}

/** 只删 public/carousel/ 内的文件；路径穿越或不在目录内返回 false，绝不删到外面。 */
export async function deleteCarouselSlideFile(imageUrl: string): Promise<boolean> {
  if (!imageUrl.startsWith("/carousel/")) return false;
  const name = imageUrl.slice("/carousel/".length);
  if (!name || name.includes("/") || name.includes("\\")) return false;
  const dir = path.resolve(getCarouselDir());
  const abs = path.resolve(dir, name);
  if (abs !== path.join(dir, name) || !abs.startsWith(dir + path.sep)) return false;
  try {
    await unlink(abs);
    return true;
  } catch {
    return false;
  }
}
