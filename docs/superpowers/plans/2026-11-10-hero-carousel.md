# Hero 右侧轮播 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 首页 Hero 右侧白卡由静态图改为图片轮播，后台可管理，最多 5 张启用。

**Architecture:** 新增 Prisma 模型 `CarouselSlide`；纯逻辑进 `src/lib/carousel.ts`（可注入 fake db，便于单元测试）；前台新客户端组件 `src/components/hero-carousel.tsx`（固定 3:2、object-cover、5 秒自动轮播、圆点+箭头、悬停暂停）；后台页 `/admin/carousel` + `src/actions/admin.ts` 的 server actions（requireRole admin、AuditLog）；种子只含 2 张校园合影。

**Tech Stack:** Next.js 15.5 + Prisma 6 + PostgreSQL，vitest。

**Spec:** 父任务（Hero 右侧白卡改轮播；用户 2026-11-10 15:12 纠正：初始只要 2 张，slide-1 红底横幅不要）。

## Global Constraints

- 轮播容器固定 `aspect-ratio: 3/2`，`object-cover` 居中裁切，不拉伸、换图不跳动，移动端同样。
- 最多 5 张启用：启用第 6 张干净拒绝并提示。
- 上传只接受 jpg/png/webp，单张 ≤ 5MB；存 `public/carousel/` 下可公开访问，绝不存私密 `uploads/`；文件名安全随机，不用用户原文件名；防路径穿越。
- 测试只跑在 `aibvt_test`，绝不碰生产 `aibvt` 库；测试库经 SSH 隧道 5433 到 Lightsail，隧道断了重建。
- 构建本地做：`NODE_OPTIONS=--max-old-space-size=2048 npx next build`；部署走 `deploy/deploy.sh`，rsync 加 `--exclude=public/ --exclude=uploads/ --exclude=.env`，绝不用 `--delete-excluded`；部署后 `rm -rf .next/server/route-cache` 再重启。
- 无启用轮播图时回退原静态 LOGO 图，不白屏；左文字、按钮、红底 Hero 不变；CSP 不动。

## Review Focus

- 用户上传非图片或超大文件时，干净拒绝且不落盘、不建行。
- 启用第 6 张时拒绝，且不产生半成品行/文件。
- 删除轮播图时 DB 行与磁盘文件都删，且 `../../` 类 imageUrl 删不到 public 外。
- 前台 1 张图时不崩（不轮播也行，箭头/圆点可隐藏）；0 张时回退静态图。
- 种子重跑幂等：2 张图 upsert，不重复建行。

---

### Task 1: 模型 + 迁移 + 种子图文件

**Files:**
- Modify: `prisma/schema.prisma`（加 `CarouselSlide`）
- Create: `prisma/migrations/20261110190000_carousel_slide/migration.sql`
- Create: `public/carousel/slide-2-campus-1.png`（源 `~/workspace/user/media_library/image/image-89.png`）
- Create: `public/carousel/slide-3-campus-2.jpeg`（源 `~/workspace/user/media_library/image/image.jpeg`）
- Test: `tests/carousel.test.ts`（迁移文件与种子文件存在性断言）

**Interfaces:**
- Produces: `model CarouselSlide { id String @id @default(cuid()); imageUrl String @unique; alt String @default(""); sort Int @default(0); isActive Boolean @default(true); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; @@index([isActive, sort]) }`
- Produces: 种子常量 `CAROUSEL_SEED_SLIDES = [{ imageUrl: "/carousel/slide-2-campus-1.png", alt: "校园合影", sort: 1 }, { imageUrl: "/carousel/slide-3-campus-2.jpeg", alt: "校园合影", sort: 2 }]`（放 `src/lib/carousel.ts`，seed.ts 引用它）

- [ ] **Step 1: Write the failing test** — `tests/carousel.test.ts` 断言迁移 SQL 含 `CREATE TABLE "CarouselSlide"`，且 `public/carousel/slide-2-campus-1.png` 与 `slide-3-campus-2.jpeg` 存在、`slide-1-aiduocheng-xiaohongshu.png` 不存在于 `public/carousel/`。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/carousel.test.ts` Expected: FAIL（模型/文件缺失）。
- [ ] **Step 3: Implement** — schema 加模型；写迁移 SQL；复制 2 张图到 `public/carousel/`（不复制 slide-1）。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/carousel.test.ts` Expected: PASS（本任务相关断言）。
- [ ] **Step 5: Commit** — `git add prisma/schema.prisma prisma/migrations/20261110190000_carousel_slide public/carousel tests/carousel.test.ts` + `git commit -m "feat: CarouselSlide model, migration and 2 seed images"`

### Task 2: 轮播纯逻辑 lib（TDD 核心）

**Files:**
- Create: `src/lib/carousel.ts`
- Test: `tests/carousel.test.ts`（追加）

**Interfaces:**
- Consumes: fake db `{ carouselSlide: { findMany, count, delete } }`（与 `src/lib/home.ts` 的 HomeDb 风格一致）
- Produces: `MAX_ACTIVE_SLIDES = 5`; `MAX_CAROUSEL_FILE_BYTES = 5*1024*1024`; `validateCarouselFile(file: { type: string; size: number }): "jpg"|"png"|"webp"`（非法类型/超大 throw，错误含“只接受图片文件”/“文件过大”）；`assertCanActivate(db, excludeId?: string): Promise<void>`（isActive 计数 ≥5 且不是给自己续启用时 throw “最多启用 5 张轮播图”）；`getActiveCarouselSlides(db): Promise<slide[]>`（where isActive，orderBy sort asc，take 5）；`saveCarouselFile(file: File): Promise<string>`（写 `public/carousel/<随机>.<ext>`，返回 `/carousel/...`，目录可用 `CAROUSEL_DIR` env 覆盖供测试用临时目录）；`deleteCarouselSlideFile(imageUrl: string): Promise<boolean>`（只删 `public/carousel/` 内文件，穿越返回 false）

- [ ] **Step 1: Write the failing test** — 覆盖：非法类型拒绝、>5MB 拒绝、jpg/png/webp 通过；`assertCanActivate` 在 5 张启用时 throw、4 张时通过、excludeId 为已启用自身时通过；`getActiveCarouselSlides` 只取 isActive、按 sort 升序、take 5（断言传给 findMany 的参数）；`saveCarouselFile` 落盘到临时目录且返回 `/carousel/` 前缀、文件名不含原文件名；`deleteCarouselSlideFile("/carousel/x.png")` 删文件、`("../../etc/passwd")` 返回 false 且不动文件。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/carousel.test.ts` Expected: FAIL（`@/lib/carousel` 不存在）。
- [ ] **Step 3: Implement `src/lib/carousel.ts`** — 最小实现通过上述测试。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/carousel.test.ts` Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: carousel lib (validation, 5-active limit, file save/delete)"`

### Task 3: 前台轮播组件 + 首页接入 + CSS

**Files:**
- Create: `src/components/hero-carousel.tsx`
- Modify: `src/app/page.tsx`（Hero 右卡用轮播，空时回退静态图）
- Modify: `src/lib/home.ts`（`getHomeSections` 增加轮播查询）
- Modify: `src/app/globals.css`（`.hero-carousel` 样式）
- Test: `tests/carousel.test.ts`（追加）+ `tests/home.test.ts`（fake db 加 `carouselSlide`）

**Interfaces:**
- Consumes: `getActiveCarouselSlides(db)`；`HeroCarousel({ slides: { imageUrl: string; alt: string }[] })`
- Produces: 首页 HTML 含轮播图 URL；空 slides 时含原静态图 `/logos/aiduocheng-xiaohongshu-horizontal.png`

- [ ] **Step 1: Write the failing test** — `getHomeSections` 的 fake db 含 `carouselSlide.findMany` 时返回 `carouselSlides`（只 isActive、sort 升序、take 5）；无 `carouselSlide` 时返回 `[]` 不抛错；`page.tsx` 含 `HeroCarousel` 与回退静态图；`hero-carousel.tsx` 源码含 `aspect-ratio` 3/2（或 CSS 类）、`5000`、圆点与箭头（aria-label 含“上一张/下一张”）、`onMouseEnter` 暂停、alt；`globals.css` 含 `.hero-carousel` 且 `aspect-ratio: 3 / 2` 与 `object-fit: cover`。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/carousel.test.ts tests/home.test.ts` Expected: FAIL。
- [ ] **Step 3: Implement** — `hero-carousel.tsx` 用 `"use client"` + `useState`/`useEffect`（setInterval 5000，hover 暂停，1 张时不启动定时器、隐藏箭头/圆点）；`home.ts` 的 `HomeDb` 加可选 `carouselSlide`，`Promise.all` 里并行查；`page.tsx` 的 `.hero-logo` 内改渲染 `<HeroCarousel slides={...} />`，空时原 `<Image>`；CSS 加 `.hero-carousel`（aspect-ratio 3/2、overflow hidden、圆角 10px、img object-fit cover、控制按钮/圆点定位）。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/carousel.test.ts tests/home.test.ts` Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: hero carousel component wired into homepage"`

### Task 4: 后台管理（页面 + server actions）+ 种子

**Files:**
- Create: `src/app/admin/carousel/page.tsx`
- Modify: `src/app/admin/layout.tsx`（NAV 加 `{ href: "/admin/carousel", label: "首页轮播" }`）
- Modify: `src/actions/admin.ts`（加 `createCarouselSlide` / `updateCarouselSlide` / `deleteCarouselSlide`）
- Modify: `prisma/seed.ts`（main 末尾前 upsert 2 张种子轮播图，引用 `CAROUSEL_SEED_SLIDES`）
- Test: `tests/carousel.test.ts`（追加）

**Interfaces:**
- Consumes: `src/lib/carousel.ts` 的全部导出
- Produces: server actions 均 `requireRole("admin")`、写 AuditLog（`carousel.create/update/delete`）、成功后 `revalidatePath("/")` 与 `/admin/carousel`；`createCarouselSlide(fd)`：无文件 throw、校验失败不落盘、`isActive=on` 时先 `assertCanActivate` 再存文件建行；`updateCarouselSlide(id, fd)`：只改白名单字段 alt/sort/isActive，从停用改启用时过 `assertCanActivate(db, id)`；`deleteCarouselSlide(id)`：删行 + `deleteCarouselSlideFile` 删文件

- [ ] **Step 1: Write the failing test** — 源码断言：后台页含文件上传 input（`type="file"`）、排序与启用/停用与删除表单、文案“最多 5 张”；layout NAV 含 `/admin/carousel`；actions 源码含三个函数名、`requireRole("admin")`、`carousel.create/update/delete` 的 AuditLog、`revalidatePath("/")`、`assertCanActivate`；seed.ts 含 `CAROUSEL_SEED_SLIDES` 与 upsert、且不含 slide-1。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/carousel.test.ts` Expected: FAIL。
- [ ] **Step 3: Implement** — 按接口写页面与 actions（复用 `src/app/admin/announcements/page.tsx` 的表单/列表风格）；seed.ts 加 2 行 upsert（where imageUrl）。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/carousel.test.ts` Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: admin carousel management and seed"`

### Task 5: 全量验证 + 部署 + 线上验收

**Files:**（不新加代码；只跑命令与核对）
- Test: 全量 `npx vitest run`；`npx tsc --noEmit`；`NODE_OPTIONS=--max-old-space-size=2048 npx next build`

**Interfaces:**
- Consumes: 前 4 个任务的提交

- [ ] **Step 1: 本地全量测试** — Run: `npx vitest run` Expected: 全部通过；若集成测试报 Prisma 初始化错，先重建 SSH 隧道（5433→Lightsail aibvt_test）再跑，仍报错则在报告中按名说明（环境问题，非代码问题）。
- [ ] **Step 2: 类型与构建** — Run: `npx tsc --noEmit` 与本地 build Expected: 均 exit 0。
- [ ] **Step 3: 测试库迁移+种子验证** — 隧道通时：`DATABASE_URL=<aibvt_test 经 5433> npx prisma migrate deploy`，再跑种子轮播部分（或 `npx prisma db seed` 的轮播 upsert），查 `carouselSlide` 表为 2 行且 isActive。
- [ ] **Step 4: 生产部署** — 按 `deploy/deploy.sh` 流程：先备份、生产 `prisma migrate deploy`、rsync（exclude 三项）、清 route-cache、重启；生产 `.env` 不动、nginx 不重装。
- [ ] **Step 5: 线上新鲜验证** — `curl https://www.aibvt.com/` 200 且含 `/carousel/slide-2-campus-1.png` 与 `/carousel/slide-3-campus-2.jpeg`；两张线上直链图 200 且 MD5 与种子一致；`/admin/carousel` 未登录 307、登录后 200；记录 URL+状态码+MD5 进最终报告。
- [ ] **Step 6: Commit** — 部署与验证记录进 `docs/` 验收小记（如有）后提交，`git commit -m "docs: hero carousel deploy and live verification"`
