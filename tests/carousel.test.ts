// Hero 右侧轮播（2026-11-10）：TDD 先写测试。
// 种子只要 2 张校园合影；slide-1 红底横幅不要进轮播、不要做种子、不要进 public/carousel/。
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  CAROUSEL_SEED_SLIDES,
  MAX_ACTIVE_SLIDES,
  assertCanActivate,
  deleteCarouselSlideFile,
  getActiveCarouselSlides,
  saveCarouselFile,
  validateCarouselFile,
} from "../src/lib/carousel";
import { getHomeSections } from "../src/lib/home";

const root = path.resolve(__dirname, "..");
const read = (p: string) =>
  existsSync(path.join(root, p)) ? (awaitImportFs(p)) : "";
// 同步读文件（vitest 环境下 readFileSync 可用）
import { readFileSync } from "node:fs";
function awaitImportFs(p: string): string {
  return readFileSync(path.join(root, p), "utf-8");
}

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
function pngFile(size = PNG_BYTES.length, name = "pic.png", type = "image/png") {
  const bytes = new Uint8Array(size);
  bytes.set(PNG_BYTES.subarray(0, Math.min(size, PNG_BYTES.length)));
  return new File([bytes], name, { type });
}

describe("Task 1: model + migration + seed images", () => {
  test("migration creates CarouselSlide table", () => {
    const sql = read("prisma/migrations/20261110190000_carousel_slide/migration.sql");
    expect(sql).toContain('CREATE TABLE "CarouselSlide"');
    expect(sql).toContain('"imageUrl"');
    expect(sql).toContain('"isActive"');
  });
  test("schema declares CarouselSlide model", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("model CarouselSlide");
    expect(schema).toContain("imageUrl");
    expect(schema).toContain("isActive");
    expect(schema).toContain("sort");
  });
  test("seed images: exactly the 2 campus photos, no slide-1", () => {
    expect(existsSync(path.join(root, "public/carousel/slide-2-campus-1.png"))).toBe(true);
    expect(existsSync(path.join(root, "public/carousel/slide-3-campus-2.jpeg"))).toBe(true);
    expect(existsSync(path.join(root, "public/carousel/slide-1-aiduocheng-xiaohongshu.png"))).toBe(false);
    expect(CAROUSEL_SEED_SLIDES).toHaveLength(2);
    expect(CAROUSEL_SEED_SLIDES.map((s) => s.imageUrl)).toEqual([
      "/carousel/slide-2-campus-1.png",
      "/carousel/slide-3-campus-2.jpeg",
    ]);
    expect(CAROUSEL_SEED_SLIDES[0].sort).toBe(1);
    expect(CAROUSEL_SEED_SLIDES[1].sort).toBe(2);
  });
});

describe("Task 2: carousel lib", () => {
  test("MAX_ACTIVE_SLIDES is 5", () => {
    expect(MAX_ACTIVE_SLIDES).toBe(5);
  });
  test("validateCarouselFile accepts jpg/png/webp, rejects others and oversize", () => {
    expect(validateCarouselFile(pngFile())).toBe("png");
    expect(validateCarouselFile(new File([new Uint8Array(10)], "a.jpg", { type: "image/jpeg" }))).toBe("jpg");
    expect(validateCarouselFile(new File([new Uint8Array(10)], "a.webp", { type: "image/webp" }))).toBe("webp");
    expect(() => validateCarouselFile(new File([new Uint8Array(10)], "a.gif", { type: "image/gif" }))).toThrow(/只接受图片文件/);
    expect(() => validateCarouselFile(pngFile(5 * 1024 * 1024 + 1))).toThrow(/文件过大/);
  });
  test("assertCanActivate throws at 5 active, passes at 4", async () => {
    const db5 = { carouselSlide: { count: async () => 5, findUnique: async () => null } };
    await expect(assertCanActivate(db5 as never)).rejects.toThrow(/最多启用 5 张轮播图/);
    const db4 = { carouselSlide: { count: async () => 4, findUnique: async () => null } };
    await expect(assertCanActivate(db4 as never)).resolves.toBeUndefined();
  });
  test("assertCanActivate allows keeping your own already-active slide on", async () => {
    const db = {
      carouselSlide: {
        count: async () => 5,
        findUnique: async () => ({ id: "self", isActive: true }),
      },
    };
    await expect(assertCanActivate(db as never, "self")).resolves.toBeUndefined();
    const dbInactive = {
      carouselSlide: {
        count: async () => 5,
        findUnique: async () => ({ id: "self", isActive: false }),
      },
    };
    await expect(assertCanActivate(dbInactive as never, "self")).rejects.toThrow(/最多启用 5 张/);
  });
  test("getActiveCarouselSlides only active, sort asc, take 5", async () => {
    let gotArgs: Record<string, unknown> = {};
    const db = {
      carouselSlide: {
        findMany: async (args: Record<string, unknown>) => {
          gotArgs = args;
          return [{ id: "b", sort: 2 }, { id: "a", sort: 1 }];
        },
      },
    };
    const rows = await getActiveCarouselSlides(db as never);
    expect(gotArgs).toEqual({ where: { isActive: true }, orderBy: { sort: "asc" }, take: 5 });
    expect(rows).toHaveLength(2);
  });
  test("saveCarouselFile lands in CAROUSEL_DIR with safe random name", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "aibvt-carousel-"));
    process.env.CAROUSEL_DIR = tmp;
    try {
      const url = await saveCarouselFile(pngFile(11, "my-photo.png"));
      expect(url.startsWith("/carousel/")).toBe(true);
      expect(url).not.toContain("my-photo");
      expect(url.endsWith(".png")).toBe(true);
      expect(existsSync(path.join(tmp, path.basename(url)))).toBe(true);
    } finally {
      delete process.env.CAROUSEL_DIR;
      rmSync(tmp, { recursive: true, force: true });
    }
  });
  test("deleteCarouselSlideFile deletes inside dir only, refuses traversal", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "aibvt-carousel-"));
    process.env.CAROUSEL_DIR = tmp;
    try {
      writeFileSync(path.join(tmp, "x.png"), "x");
      expect(await deleteCarouselSlideFile("/carousel/x.png")).toBe(true);
      expect(existsSync(path.join(tmp, "x.png"))).toBe(false);
      expect(await deleteCarouselSlideFile("../../etc/passwd")).toBe(false);
      expect(await deleteCarouselSlideFile("/carousel/../secret.txt")).toBe(false);
      expect(await deleteCarouselSlideFile("/carousel/missing.png")).toBe(false);
    } finally {
      delete process.env.CAROUSEL_DIR;
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("Task 3: homepage wiring", () => {
  test("getHomeSections returns carouselSlides when db has them", async () => {
    const base = {
      announcement: { findMany: async () => [] },
      category: { findMany: async () => [] },
      influencer: { findMany: async () => [], count: async () => 0, groupBy: async () => [] },
      job: { findMany: async () => [] },
      recruit: { findMany: async () => [] },
      carouselSlide: {
        findMany: async () => [
          { id: "1", imageUrl: "/carousel/slide-2-campus-1.png", alt: "校园合影", sort: 1 },
        ],
      },
    };
    const s = await getHomeSections(base as never);
    expect(s.carouselSlides).toHaveLength(1);
    expect((s.carouselSlides as { imageUrl: string }[])[0].imageUrl).toBe("/carousel/slide-2-campus-1.png");
  });
  test("getHomeSections returns [] carouselSlides when db lacks the model", async () => {
    const base = {
      announcement: { findMany: async () => [] },
      category: { findMany: async () => [] },
      influencer: { findMany: async () => [], count: async () => 0, groupBy: async () => [] },
      job: { findMany: async () => [] },
      recruit: { findMany: async () => [] },
    };
    const s = await getHomeSections(base as never);
    expect(s.carouselSlides).toEqual([]);
  });
  test("page uses HeroCarousel with fallback to original static logo", () => {
    const src = read("src/app/page.tsx");
    expect(src).toContain("HeroCarousel");
    expect(src).toContain("/logos/aiduocheng-xiaohongshu-horizontal.png");
  });
  test("hero carousel: 3:2, 5s autoplay, dots+arrows, hover pause, alt", () => {
    const src = read("src/components/hero-carousel.tsx");
    expect(src).toContain("5000");
    expect(src).toContain("上一张");
    expect(src).toContain("下一张");
    expect(src).toContain("onMouseEnter");
    expect(src).toContain("alt");
    expect(src).toContain("hero-carousel");
    const css = read("src/app/globals.css");
    expect(css).toContain(".hero-carousel");
    expect(css).toContain("aspect-ratio: 3 / 2");
    expect(css).toContain("object-fit: cover");
  });
});

describe("Task 4: admin management", () => {
  test("admin carousel page has upload, sort, toggle, delete and 5-max copy", () => {
    const src = read("src/app/admin/carousel/page.tsx");
    expect(src).toContain('type="file"');
    expect(src).toContain("最多 5 张");
    expect(src).toContain("createCarouselSlide");
    expect(src).toContain("updateCarouselSlide");
    expect(src).toContain("deleteCarouselSlide");
  });
  test("admin nav links to /admin/carousel", () => {
    expect(read("src/app/admin/layout.tsx")).toContain("StitchShell");
    expect(JSON.parse(read("src/design/stitch-admin/sidebar.json"))).toContain('href="/admin/carousel"');
  });
  test("admin actions enforce role, audit log, revalidate, 5-limit", () => {
    const src = read("src/actions/admin.ts");
    for (const fn of ["createCarouselSlide", "updateCarouselSlide", "deleteCarouselSlide"]) {
      expect(src).toContain(fn);
    }
    expect(src).toContain("assertCanActivate");
    expect(src).toContain("carousel.create");
    expect(src).toContain("carousel.delete");
    expect(src).toContain('revalidatePath("/")');
  });
  test("seed upserts the 2 carousel slides and never slide-1", () => {
    const src = read("prisma/seed.ts");
    expect(src).toContain("CAROUSEL_SEED_SLIDES");
    expect(src).toContain("carouselSlide");
    expect(src).not.toContain("slide-1-aiduocheng");
  });
});
