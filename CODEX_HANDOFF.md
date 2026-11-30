# Codex 接手任务书（aibvt 校园达人平台）

> 生成时间：2026-11-30。来源：本轮「按《校园达人平台开发总纲》补齐后端」完成后，把剩余任务交接给 Codex。
> 项目路径：后端 `~/Downloads/aibvt-web`，小程序 `~/Downloads/aibvt-mini`。
> **交接纪律：以下「已完成」不要重做；只做「接下来的任务」。每完成一项必须实际跑验证并贴输出，不得声称「已通过」除非真跑过。**

## 0. 技术栈与命令

- 后端：Next.js 15 + React 19 + TypeScript（strict）+ Prisma 6 + PostgreSQL；接口在 `src/app/api/v1/**/route.ts`，纯函数在 `src/lib/**`，测试在 `tests/**`（vitest）。
- 小程序：原生微信小程序（`~/Downloads/aibvt-mini`），接口域名 `https://api.aidpt.com`。
- 本机可用命令（Node 在 `/Users/lisime/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`）：
  - `prisma validate --schema prisma/schema.prisma`（需设 `DATABASE_URL` 占位）
  - `prisma generate`
  - `tsc --noEmit -p tsconfig.json`（当前 0 错误）
  - `npm run check:env`、`npm run backfill:tier`
- 注意：本机 vitest 因原生二进制（rollup/esbuild）签名问题跑不起来；**不要**据此判定代码错，改用 `tsc` + 独立脚本验证纯函数。

## 1. 已完成（勿重做）

### 安全/合规
- `src/lib/crypto-id.ts`：身份证加密/哈希生产 fail-closed（未配 `ID_CARD_ENCRYPTION_KEY`/`ID_CARD_HASH_SALT` 直接抛错）。
- `.env.example`、`.gitignore`、`scripts/check-env.ts`（`npm run check:env`）。
- `/api/v1/user/deletion` 注销接口；小程序 `settings.js` 注销闭环；`app.js` 隐私授权；`project.config.json` 关 sourcemap。
- `src/lib/sms.ts` 每日限额改北京时间。

### 总纲后端板块
- 达人分级：`src/lib/influencer-tier.ts`；`Influencer.fansCount/tier`；`scripts/backfill-influencer-tier.ts`；seed 已同步。
- 订单 95/5：`src/lib/settlement.ts`。
- 助学金：`src/lib/scholarship.ts`。
- 培训补贴：`src/lib/subsidy.ts`。
- 会员等级：`src/lib/member-tier.ts`。
- 表（schema + 迁移 `20261130190000_order_settlement_tiers`）：Order、Settlement、ScholarshipPayout、TrainingSignup、SubsidyRecord、MemberTier、Invitation、Resume、JobApplication。
- 学生任务：Task、TaskClaim（迁移 `20261130200000_student_tasks`）。

### 补齐的小程序接口
- `/api/v1/student-tasks`（GET/POST/PUT）、`/api/v1/takedown-requests`、`/api/v1/creator-applications`、`/api/v1/invitations`（GET/POST）、`/api/v1/settlements`（GET）。
- `src/lib/rate-limit.ts`（进程内限流）。
- 已 `prisma validate` 通过、`tsc --noEmit` 0 错误。

## 2. 接下来的任务（按优先级）

### P1 业务闭环（用已有纯函数接数据库/后台，别重写引擎）

1. **订单结算闭环**
   - 建 `src/actions/orders.ts`（或 `src/lib/order-flow.ts`）：商家/代理创建订单 → 用 `splitOrder()` 落 `studentCents/platformCents` → 状态流转用 `canTransitionOrder()`（`pending→in_progress→awaiting_accept→settled`）。
   - 后台 `/admin` 加订单列表与状态操作；学生侧 `/api/v1/settlements` 已读 Settlement，需补"按月生成 Settlement"的任务（可放 `scripts/` 或后台按钮）。
   - 验收：新建一笔 5000 分订单，DB 里 student=4750/platform=250；非法状态流转被拒。

2. **达人分级 API 输出**
   - `GET /api/v1/influencers` 与 `/api/v1/influencers/[id]` 返回 `fansCount`、`tier`（`tierOf()` 落档值）；公开页带等级徽标数据。
   - 验收：随机达人接口返回 tier 与粉丝区间一致；素人（0–999）显示"素人"但 `amateur=true` 的仍被排除。

3. **爆款榜助学金结算**
   - `scripts/settle-scholarship.ts`：按周榜取前 10，用 `scholarshipAmount()` + `scholarshipEligible()`（原创 + 满 30 天）写 `ScholarshipPayout`；幂等（同 period 不重复）。
   - 验收：第 1 名 100000 分；非原创/未满 30 天 eligible=false。

4. **培训报名**
   - `POST /api/v1/training-signup`（公开/带班老师）+ 后台批量导入 `TrainingSignup`；账号开通状态更新。
   - 验收：重复手机号不重复建；`source` 区分 public_signup/teacher_list。

5. **补贴核算**
   - `POST/GET /api/v1/subsidy-records`（后台 admin）；用 `subsidyPerPerson/subsidyTotal` 核算；与 Order 完全隔离。
   - 验收：初级 800 元、紧缺 +30%、就业达标 +20% 与 `lib/subsidy.ts` 测试一致。

6. **会员等级开通**
   - `MemberTier` 的创建/查询；与 `invitations` 的黄V/红V 门禁联动（已接 `db.memberTier`）。
   - 验收：黄V 可发邀约，蓝V 被 403。

### P2 工程/运维

7. 把 `src/lib/rate-limit.ts` 挂到更多写接口（verification、applications、merchant 写操作）。
8. 结构化日志 + `/api/health` 已有，补 `/metrics` 或接入阿里云监控；关键错误告警。
9. **重写 `ARCHITECTURE.md`**：现文档写的是 AWS Lightsail，实际是阿里云（OSS + SMS + api.aidpt.com），必须改成现状。
10. 两端纳入 Git + CI：后端 `vitest` + `prisma generate` + `next build`；小程序 `node --test tests/*.cjs`。
11. `next.config.ts` CSP 收窄 `'unsafe-inline'`（script 去 unsafe-inline，style 用 hash/nonce），`img-src` 收敛到本站+OSS。
12. **小程序功能开关收口**：`utils/features.js` 13 项全 false，但页面/入口还在；统一「未开放入口用 wx:if 收起或显示『即将开放』」，避免点了吃错误。
13. 支付模块（`/api/v1/membership/*`、`/api/v1/payments/*`）：**需先拿到微信支付商户号/证书/回调**，未拿到前不要写死；`features.payments=false` 已挡住。

### P3
14. 分页统一（小程序 `creators.js` 硬编码 pageSize:100 vs lists.js 50）；`utils/request.js` 里 legacy session key（`https://47.104.231.192`）清理；`lib/wechat.ts` access_token 并发去重。

## 3. 硬约束（违反即返工）

1. **总纲红线**：只面向在校大学生；站内不出现收益/价格/佣金/分成数字（**仅两例外**：达人招募费用、招聘岗位时薪/月薪）；素人 `amateur=true` 在所有公开查询排除；五条内容红线。
2. **金额一律「分」**（Int + `*Cents`），禁止浮点。
3. **达人等级 ≠ amateur 隐藏标记**：等级是公开分级（0–999 素人），amateur 是隐藏标记，两者分开。
4. **迁移先行**：改 schema 必须同时写 `prisma/migrations/<ts>_xxx/migration.sql`，并用 `prisma validate` 验证。
5. **诚实纪律**：没跑过的验证不许说「已通过」；vitest 跑不了就说明原因，用 `tsc`/独立脚本替代。
6. 写操作只走 Server Actions 或 `/api/v1` 路由，统一 `{code,message,data}` 响应、`activeApiUser` 鉴权。

## 4. 验收方式（每项）

- `DATABASE_URL=placeholder prisma validate --schema prisma/schema.prisma` → valid
- `tsc --noEmit -p tsconfig.json` → 0 error
- 纯函数改动：加/跑对应 `tests/*.test.ts`（或独立 node 脚本）
- 涉及 DB 的：在测试库 `prisma migrate deploy` 后跑；本机无 PG 时标「待验证」

## 5. 相关文件索引

| 内容 | 路径 |
|---|---|
| 总纲原文 | 用户提供的 `校园达人平台开发总纲（已调整部分）.docx` |
| 后端板块说明 | `aibvt-总纲后端板块完善说明.md`（workspace） |
| 前一轮修复记录 | `aibvt-改进实施记录.md`（workspace） |
| 纯函数引擎 | `src/lib/{influencer-tier,settlement,scholarship,subsidy,member-tier}.ts` |
| 新增接口 | `src/app/api/v1/{student-tasks,takedown-requests,creator-applications,invitations,settlements}/route.ts` |
| 迁移 | `prisma/migrations/20261130190000_order_settlement_tiers`、`20261130200000_student_tasks` |
