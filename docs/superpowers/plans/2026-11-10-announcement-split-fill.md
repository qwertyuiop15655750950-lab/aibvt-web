# 公告拆分与首页补满 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- []`) syntax for tracking.

**Goal:** 首页公告拆成“新闻公告 / 最新政策”两块各 3 条；招聘、招募各补满 3 个（一行）。

**Architecture:** 分类是 `Category`（scope=announcement）数据，不改模型；`getHomeSections` 按分类名各取 3 条；`page.tsx` 两块分开展示；新内容全部进 `prisma/seed.ts`（幂等 upsert，`update: {}` 保护线上已替换的拟真内容）；已有 2 条公告的归类与旧分类删除走一次性 SQL。

**Tech Stack:** Next.js 15.5 + Prisma 6 + PostgreSQL，vitest。

**Spec:** 父任务（2026-11-10）：用户已定“生成拟真内容补满（推荐）”；拟真内容有名有姓、看起来真实，`isSample=false`，前台不标；不编假官方原文链接（sourceUrl 一律 `https://www.xiaohongshu.com`）、不编假日期当真日期（publishedAt/eventAt 只用真实日历日期）；来源写“小红书官方”时正文只做拟真占位，交付时说明正式上线前须换真实内容。

## Global Constraints

- 现有 2 条公告重新归类：小红书本地生活新规解读→最新政策，创作者认证流程说明→新闻公告。
- 新分类：新闻公告（`sample-cat-ann-1`，sort 1）、最新政策（`sample-cat-ann-2`，sort 2），scope=announcement；旧分类“平台政策”（`sample-cat-ann-0`）在两条公告迁出后删除，种子里同步去掉。
- 首页每类取 3 条（published，pinned desc + publishedAt desc）；招聘、招募首页已是 take 3 / grid3，结构不动，只补数据。
- 测试只跑在 `aibvt_test`，绝不碰生产库；部署走 `deploy/deploy.sh` 流程（备份、rsync 三 exclude、清 route-cache、重启）。
- 不擅自改轮播；不改 `/announcements` 列表页逻辑。

## Review Focus

- 归类错一条，首页两块就串味：新规解读必须在最新政策，认证流程必须在新闻公告。
- 拟真内容混进真实口径：sourceUrl 只用小红书首页，不编 `explore/` 假链接；正文不编具体官方文号。
- 招募数字须自洽：已招 ≤ 需招，费用与字段齐全，status 须为 open 否则首页取不到。
- 种子重跑幂等：新行 upsert by id，不重复建行；旧行 `update: {}` 不覆盖线上已替换内容。

---

### Task 1: 种子内容（分类 + 4 条公告 + 1 岗位 + 2 招募）

**Files:**
- Modify: `prisma/seed.ts`
- Test: `tests/announcement-split.test.ts`

**Interfaces:**
- Produces: 分类 `sample-cat-ann-1` 新闻公告 / `sample-cat-ann-2` 最新政策；公告 `sample-ann-3` 红薯商书院首期达人训练营开营（新闻公告）、`sample-ann-4` 校园探店活动回顾：南长街周末探店（新闻公告）、`sample-ann-5` 小红书社区规范要点梳理：达人发笔记前必读（最新政策）、`sample-ann-6` 本地生活商家入驻资料清单说明（最新政策），均 `isSample: false`、source `小红书官方`、sourceUrl `https://www.xiaohongshu.com`；岗位 `sample-job-3` 短视频剪辑岗（neirong，2 人）；招募 `sample-recruit-2` 崇安寺商圈探店招募（2026-11-21 14:00）、`sample-recruit-3` 蠡湖景区旅拍招募（2026-11-22 09:00），数字齐全、status open。

- [] **Step 1: Write the failing test** — seed.ts 含两个新分类名 + scope announcement、不含“平台政策”分类创建；含 4 个新公告标题与 `isSample: false`；含 sample-job-3 与 sample-recruit-2/3；`announcements` 种子里 sample-ann-1 的 categoryId 为 sample-cat-ann-2、sample-ann-2 的为 sample-cat-ann-1。
- [] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/announcement-split.test.ts` Expected: FAIL。
- [] **Step 3: Implement** — 按接口改 seed.ts（新分类 upsert、anns 数组改 categoryId、加 4 条公告、1 岗位、2 招募；新公告 create 值直接写拟真内容）。
- [] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/announcement-split.test.ts` Expected: PASS（本任务断言）。
- [] **Step 5: Commit** — `git commit -m "feat: seed announcement split categories and fill content"`

### Task 2: 首页拆分（getHomeSections + page.tsx）

**Files:**
- Modify: `src/lib/home.ts`（加 `newsAnnouncements`、`policyAnnouncements`，各 take 3）
- Modify: `src/app/page.tsx`（“最新公告”一区改为新闻公告、最新政策两区）
- Test: `tests/announcement-split.test.ts`（追加）+ `tests/home.test.ts`（须仍通过）

**Interfaces:**
- Consumes: `db.announcement.findMany({ where: { status: "published", category: { name: "新闻公告"}}, orderBy: [{ pinned: "desc"}, { publishedAt: "desc"}], take: 3, include: { category: { select: { name: true}}}})`，最新政策同理换名。
- Produces: `getHomeSections` 返回含 `newsAnnouncements`、`policyAnnouncements`（各 ≤3）；`announcements`（take 4）保留；page 含 `<h2>新闻公告</h2>` 与 `<h2>最新政策</h2>`。

- [] **Step 1: Write the failing test** — recording fake db：`getHomeSections` 返回 news/policy 各 3 条，且传给 findMany 的 where 含对应分类名、take 为 3；page.tsx 含两个 h2。
- [] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/announcement-split.test.ts tests/home.test.ts` Expected: FAIL。
- [] **Step 3: Implement** — home.ts 加两次查询并返回；page.tsx 把最新公告区改为两区 map（复用 notice 样式）。
- [] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/announcement-split.test.ts tests/home.test.ts` Expected: PASS。
- [] **Step 5: Commit** — `git commit -m "feat: split homepage announcements into news and policy sections"`

### Task 3: 后台同步 + 数据落地（测试库 → 生产）+ 部署验证

**Files:**（不新加代码；只跑命令与核对；归类 SQL 存 `~/workspace/aibvt/announcement-split-2026-11-10.sql`）

**Interfaces:**
- Consumes: Task 1、2 的提交

- [] **Step 1: 后台同步确认** — 断言（已在测试文件里）：`listAnnouncementCategories` 只列 scope=announcement；`/admin/announcements` 新建/筛选表单用该函数，新分类种子进库后自动出现，无需改后台代码。
- [] **Step 2: 测试库落地** — 隧道通时：`DATABASE_URL=<aibvt_test> npx tsx prisma/seed.ts`（幂等），再跑归类 SQL（ann-1→最新政策、ann-2→新闻公告、删 sample-cat-ann-0）；查库：每类 3 条 published、岗位 3 个、招募 open 3 场。
- [] **Step 3: 全量测试 + 构建** — Run: `DATABASE_URL=<aibvt_test> npx vitest run` Expected: 全过；`npx tsc --noEmit` 与本地 build Expected: exit 0。
- [] **Step 4: 生产部署** — 备份 → 生产 `npm run seed`（只新增，不覆盖）→ 归类 SQL → rsync → 清 route-cache → 重启；生产 `.env` 不动、nginx 不重装。
- [] **Step 5: 线上新鲜验证** — `curl https://www.aibvt.com/` 200；首页含新闻公告 3 条、最新政策 3 条、招聘 3 个、招募 3 场；`/admin/announcements` 未登录 307；记录进验收小记并提交。
