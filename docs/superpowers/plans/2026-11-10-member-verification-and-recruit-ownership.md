# 会员实名核实与招募归属 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 注册分商家会员与达人会员并实名人工核实；招募归属到商家、已招/还需人数由商家手动录入真实数据；公告后台补齐筛选与分页。

**Architecture:** Prisma 增加 MemberType 与 Verification 模型、Recruit 增加 ownerId；核实证件存服务器磁盘（public/ 之外），仅管理员经受保护路由查看；商家在 /merchant/recruits 管理自己的招募；公告后台加状态/分类/关键词筛选与分页。

**Tech Stack:** Next.js 15.5 (App Router, Server Actions), Prisma 6.18 + PostgreSQL 16, NextAuth Credentials, vitest.

**Spec:** 用户 2026-11-10 三条指令（本旁聊）：(1) 达人粉丝数等信息不用实时更新，不用管；(2) 公告新闻类版块后台可手动新增、更改、筛减；(3) 注册分商家会员与达人会员，均须真实信息：商家提交营业执照与个人真实联系方式（含身份证），人工核实；达人会员面向在校学生，实名认证并提交相关资料。招募的已招募/还需要信息要真实，由人手动录入，部分录入者是商家用户。

## Global Constraints

- 达人（Influencer）粉丝数等信息不做任何自动/实时更新，不建同步任务，不调小红书/抖音接口。
- 站内不谈收益、价格、佣金数字（达人招募版块费用数字除外，费用仅作参考数、不做交易）。
- 受众只给大学生看；不招城市子公司、不招代理。
- 第一校长 LOGO 只用黑或白、原图原样用；其余 LOGO 可按实际情况调整。
- 证件图片与身份证号是敏感信息：只存服务器磁盘（public/ 之外），只允许管理员与本人查看，绝不进公开路由、不进日志、不进 seed。
- 构建在本地做，只传 standalone 产物；部署后必须清 `.next/server/route-cache` 再重启（deploy.sh 步骤 6）。
- rsync 只用 `--exclude=.env`，永远不用 `--delete-excluded`；standalone 同步加 `--exclude=public/`。
- 每个任务先写失败测试再实现；验收只认 superpowers-verification-before-completion 的新鲜证据。
- 现有 83 个测试必须全过；新增测试覆盖新行为。

## Review Focus

- 商家证件/身份证图片被未授权访问（公开 URL 猜到即能下载）——应返回 401/404，只允许管理员与本人。
- 未核实商家创建招募或改他人招募的数字——未批准的商家、非本人所有的招募必须拒绝。
- 注册时只选了类型但未提交证件却获得已核实身份——未提交完整资料不得进入 pending，更不得自动 approved。
- 公告筛选分页越界或筛选后总数不对——页码越界应回到合法页，筛选计数与列表一致。
- 证件文件类型/大小未限制导致磁盘被大文件塞满——只接受图片（jpg/png/webp），单文件 ≤5MB。

---

## File Structure

| 文件 | 职责 |
|---|---|
| `prisma/schema.prisma` | 新增 MemberType、VerifyStatus 枚举与 Verification 模型；User 加 memberType；Recruit 加 ownerId |
| `prisma/migrations/*` | 上述 schema 的迁移（prisma migrate dev 命名） |
| `src/lib/verification.ts` | 证件存储路径、允许类型/大小、Verification 状态机 helper |
| `src/lib/uploads.ts` | 磁盘保存与读取证件文件（UPLOAD_DIR，默认 `<cwd>/uploads`） |
| `src/actions/verification.ts` | 提交核实、管理员批准/拒绝/要求补资料 |
| `src/actions/merchant-recruits.ts` | 商家创建/编辑自己的招募（含 need/got 手动录入） |
| `src/actions/admin.ts`（改） | 公告管理补分类；用户管理显示 memberType 与核实状态 |
| `src/app/auth/signup/page.tsx`（改） | 两步注册：先选商家会员/达人会员，再填对应表单与证件上传 |
| `src/app/auth/verify-pending/page.tsx`（新） | 提交后“等待人工核实”提示页 |
| `src/app/admin/verifications/page.tsx`（新） | 人工核实队列：列表、查看证件、批准/拒绝/要求补资料 |
| `src/app/admin/users/page.tsx`（改） | 显示 memberType 与核实状态 |
| `src/app/admin/announcements/page.tsx`（改） | 状态/分类/关键词筛选、分页、分类下拉 |
| `src/app/admin/recruits/page.tsx`（改） | 显示招募归属商家（owner） |
| `src/app/merchant/recruits/page.tsx`（新） | 商家管理自己的招募：新建、编辑 need/got、改状态 |
| `src/app/api/admin/verification-file/route.ts`（新） | 管理员查看证件文件的受保护路由 |
| `tests/verification.test.ts`、`tests/uploads.test.ts` 等 | 各任务的测试 |

---

### Task 1: Prisma schema —— 会员类型、核实模型、招募归属

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_member_verification/`
- Test: `src/lib/verification.test.ts`

**Interfaces:**
- Consumes: 现有 `User`、`Recruit`、`Category` 模型。
- Produces: `MemberType`（`merchant | creator`）、`VerifyStatus`（`pending | approved | rejected | needs_info`）、`Verification` 模型；`User.memberType`（`MemberType?`，老用户为 null）；`Recruit.ownerId`（`String?`，指向 `User.id`，平台招募为 null）。

**Verification 模型字段（全部按此命名）：**
`id`（cuid）、`userId`（String，`@unique`，一用户一条）、`memberType`（MemberType）、`status`（VerifyStatus，默认 `pending`）、`realName`（String）、`phone`（String）、`idCardNo`（String）、`businessName`（String?，商家）、`businessLicenseNo`（String?，商家）、`licenseFile`（String?，商家营业执照图路径）、`school`（String?，达人）、`studentId`（String?，达人）、`studentCardFile`（String?，达人学生证图路径）、`idFrontFile`（String?，身份证正面图路径）、`idBackFile`（String?，商家身份证反面图路径）、`note`（String?，管理员审核备注）、`reviewedAt`（DateTime?）、`reviewedBy`（String?）、`createdAt`、`updatedAt`。`User` 加 `verification Verification?` 反向关系；`Recruit` 加 `owner User? @relation(fields: [ownerId], references: [id])`。

- [ ] **Step 1: Write the failing test** — `src/lib/verification.test.ts`：断言 `MemberType` 含 `merchant`/`creator`，`Verification` 可建一条 `merchant` 记录且 `status` 默认 `pending`；断言 `Recruit` 可建一条 `ownerId` 为某用户的记录。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run src/lib/verification.test.ts`。Expected: FAIL（Prisma Client 无此模型/字段）。
- [ ] **Step 3: Implement schema + migration** — 按上面字段改 `prisma/schema.prisma`，跑 `npx prisma migrate dev --name member_verification` 生成迁移，跑 `npx prisma generate`。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run src/lib/verification.test.ts`。Expected: PASS。
- [ ] **Step 5: Commit** — `git add prisma/schema.prisma prisma/migrations/<new> src/lib/verification.test.ts`；`git commit -m "feat: member type, verification model, recruit owner"`。

### Task 2: 证件文件存储与受保护查看路由

**Files:**
- Create: `src/lib/uploads.ts`, `src/app/api/admin/verification-file/route.ts`
- Test: `tests/uploads.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `Verification` 字段名（`*File` 存相对路径）。
- Produces: `saveVerificationFile(userId, field, file) -> string`（相对路径，形如 `verification/<userId>/<field>-<ts>.<ext>`）；`readVerificationFile(relPath) -> Buffer | null`；`GET /api/admin/verification-file?file=<relPath>` 仅管理员/super_admin 可读，非管理员返回 401。

**规则：** 只接受 `image/jpeg`、`image/png`、`image/webp`，单文件 ≤5MB，否则抛错；`UPLOAD_DIR` 环境变量指定根目录，未设时默认 `<process.cwd()>/uploads`（生产即 `/var/www/aibvt/uploads`，在 public/ 之外）；文件名不含用户原文件名。

- [ ] **Step 1: Write the failing test** — `tests/uploads.test.ts`：非图片类型应抛错；>5MB 应抛错；保存后按相对路径能读回同一字节；未授权请求查看路由返回 401。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/uploads.test.ts`。Expected: FAIL。
- [ ] **Step 3: Implement `src/lib/uploads.ts` 与查看路由** — 按上面规则实现；路由用 NextAuth session 校验角色。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/uploads.test.ts`。Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: verification file storage and protected admin file route"`。

### Task 3: 注册分两类 + 提交实名核实

**Files:**
- Modify: `src/actions/auth.ts`（signup 改为接受 memberType 与核实资料）、`src/app/auth/signup/page.tsx`
- Create: `src/actions/verification.ts`（`submitVerification`）、`src/app/auth/verify-pending/page.tsx`
- Test: `tests/verification.test.ts`

**Interfaces:**
- Consumes: Task 1 的模型、Task 2 的 `saveVerificationFile`。
- Produces: `submitVerification(userId, memberType, fields, files)` 创建 `Verification`（`status=pending`）；注册成功后跳 `/auth/verify-pending`。

**表单字段：**
- 共用：邮箱*、密码（≥8 位）*、昵称（选填）。
- 商家会员（`merchant`）：真实姓名*、手机号*、门店/企业名称*、营业执照号*、营业执照图片*、身份证号*、身份证正面图*、身份证反面图*。
- 达人会员（`creator`，在校学生）：真实姓名*、手机号*、学校*、学号*、学生证图片*、身份证号*、身份证正面图*。
- 缺任一必填项或文件不合规（Task 2 规则）时拒绝提交并报错；不创建已核实身份；同一用户重复提交时更新同一条 `Verification`（保持 `pending`，不另建）。

- [ ] **Step 1: Write the failing test** — `tests/verification.test.ts`：商家缺营业执照图应失败；达人缺学生证图应失败；完整商家资料应创建 `Verification` 且 `status=pending`、`User.memberType=merchant`；重复提交不另建记录。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/verification.test.ts`。Expected: FAIL。
- [ ] **Step 3: Implement** — `submitVerification` 与新版 signup 页面（先选类型卡片，再显示对应表单，文件用 `<input type="file" accept="image/*">`）。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/verification.test.ts`。Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: merchant/creator signup with real-name verification submission"`。

### Task 4: 管理员人工核实队列

**Files:**
- Create: `src/app/admin/verifications/page.tsx`
- Modify: `src/app/admin/users/page.tsx`（显示 memberType 与核实状态）
- Test: `tests/verification.test.ts`（追加）

**Interfaces:**
- Consumes: Task 1 的 `Verification`、Task 3 的 `submitVerification`、Task 2 的查看路由。
- Produces: `reviewVerification(id, decision, note?, actorId?)`（4 参；模块不是 `"use server"`，函数内查库复核 actor 的 admin 身份；3 参调用会 fail-closed 报错“无权限”），decision 为 `approved | rejected | needs_info`；批准时写 `reviewedAt`/`reviewedBy`；拒绝/要求补资料时必须写 `note`。

**页面：** 仅管理员/super_admin；默认列 pending，可按状态筛选；每行显示 memberType、真实姓名、手机号、商家企业名/学校、提交时间；点开看证件图（走 Task 2 的受保护路由）；批准/拒绝/要求补资料三个操作。

- [ ] **Step 1: Write the failing test** — 追加到 `tests/verification.test.ts`：批准后 `status=approved` 且有 `reviewedAt`；拒绝无 `note` 应失败；非管理员调用应失败。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/verification.test.ts`。Expected: FAIL。
- [ ] **Step 3: Implement** — `reviewVerification` 与 `/admin/verifications` 页面；在 `/admin` 首页加“人工核实”入口与 pending 计数。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/verification.test.ts`。Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: admin manual verification queue"`。

### Task 5: 商家管理自己的招募（已招/还需手动录入真实数）

**Files:**
- Create: `src/actions/merchant-recruits.ts`、`src/app/merchant/recruits/page.tsx`
- Modify: `src/app/admin/recruits/page.tsx`（显示归属商家）
- Test: `tests/merchant-recruits.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `Recruit.ownerId`、Task 4 的批准状态。
- Produces: `createMerchantRecruit(userId, data)`、`updateMerchantRecruit(userId, recruitId, data)`；仅 `memberType=merchant` 且核实 `approved` 的用户可用；只能操作自己 `ownerId` 的招募。

**规则：** 商家新建招募时 `ownerId` 写本人；`needCamera/needLive/needNote/needAmateur` 与 `gotCamera/gotLive/gotNote/gotAmateur`、`feePerPerson`、`status`（`open | closing_soon | full`）均由商家在页面上手动填写/修改（不自动算、不从申请自动扣减）；`got*` 不得大于对应 `need*`（为 0 的 need 除外）；前台招募详情显示的数字即此处录入的数字。

- [ ] **Step 1: Write the failing test** — `tests/merchant-recruits.test.ts`：未核实商家创建应失败；改他人招募应失败；`gotCamera > needCamera` 应失败；本人创建并改 `got*` 应成功且前台读到的数字一致。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run tests/merchant-recruits.test.ts`。Expected: FAIL。
- [ ] **Step 3: Implement** — 两个 server action 与 `/merchant/recruits` 页面（列表 + 新建/编辑表单，含四类 need/got 与费用）；导航给已核实商家显示“我的招募”入口；admin 招募页每行显示归属商家邮箱。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run tests/merchant-recruits.test.ts`。Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: merchant-owned recruits with manual headcounts"`。

### Task 6: 公告后台补齐筛选、分页与分类

**Files:**
- Modify: `src/app/admin/announcements/page.tsx`、`src/actions/admin.ts`（公告创建/更新接受 `categoryId`）
- Test: `src/app/admin/announcements.test.ts`（新建，或并入现有 admin 测试）

**Interfaces:**
- Consumes: 现有 `createAnnouncement/updateAnnouncement/publishById/archiveById/deleteContent`、`Category`（`scope=announcement`）。
- Produces: 公告后台支持 `?status=&categoryId=&q=&page=`；每页 20 条，带上一页/下一页；新建/编辑表单有分类下拉。

**规则：** `status` 可选 `published | draft | archived`（默认全部）；`q` 按标题模糊匹配；页码越界时回到第 1 页；筛选后的总数与列表一致；分类下拉只列 `scope=announcement` 的分类。

- [ ] **Step 1: Write the failing test** — 断言：按 `status=draft` 只返回草稿；按关键词只返回含该词的标题；第 2 页与第 1 页不重叠；分类下拉不含 `scope=course` 的分类。
- [ ] **Step 2: Run test to verify it fails** — Run: `npx vitest run <对应测试文件>`。Expected: FAIL。
- [ ] **Step 3: Implement** — 改写 `/admin/announcements` 为读 `searchParams` 的服务端筛选+分页，表单加 `categoryId` 下拉。
- [ ] **Step 4: Run test to verify it passes** — Run: `npx vitest run <对应测试文件>`。Expected: PASS。
- [ ] **Step 5: Commit** — `git commit -m "feat: announcement admin filters, pagination and category"`。

### Task 7: 全量测试、部署与验收

**Files:**
- （无新文件；跑测试、部署、复核）

**Interfaces:**
- Consumes: Task 1–6 的全部交付。
- Produces: 线上可用的新注册、核实、商家招募、公告筛选；83 个旧测试全过 + 新增测试全过。

- [ ] **Step 1: Run full test suite** — Run: `npx vitest run`（在 `~/workspace/aibvt/app`）。Expected: 全部通过（含新增）。
- [ ] **Step 2: Run typecheck + build** — Run: `npx tsc --noEmit && npm run build`。Expected: 通过；构建产物为 standalone。
- [ ] **Step 3: Deploy** — 本地构建后按 `deploy.sh` 传 standalone（不跑第 5 步重装 nginx），清 `.next/server/route-cache` 后重启 `aibvt` 服务。
- [ ] **Step 4: Verify live** — 首页/公告/招募/注册页 200；注册一个测试商家走完提交→后台核实→批准→商家建招募改数字→前台数字一致；公告筛选与分页可用。
- [ ] **Step 5: Commit + record** — 如有部署期修正则提交；把上线结果写进 `~/MEMORY.md`（aibvt 条目）与 `~/workspace/aibvt/app/docs/REVIEW-2026-11-10-v3.md`。
