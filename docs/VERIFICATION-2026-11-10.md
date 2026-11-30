# aibvt.com MVP 验收报告（2026-11-10）

> 验收负责人 skill：`superpowers-verification-before-completion`，按 `~/workspace/custom-skills/PROGRAMMING_WORKFLOW_ROUTING.md` 走。
> 本报告只记验收人亲手跑的新鲜验证证据（命令 + 结果 + 时间），不转述开发/审查报告当证据。
> 验收对象：`~/workspace/aibvt/app/`（Next.js + Prisma + PostgreSQL MVP）。
> 对照依据：`PLAN.md`（12 任务）、`ARCHITECTURE.md`、初审 `docs/REVIEW-2026-11-10.md`、复审 `docs/REVIEW-2026-11-10-v2.md`。
> 验证时间：2026-11-10 01:26–01:30 CST（UTC 2026-11-09 17:26–17:30）。本阶段不部署、不碰生产服务器。

## 结论：通过，可以进入部署阶段

- 5 大验收项全部通过（测试 / 类型 / 构建 / 种子对账 / HTTP 实测 / P0 探针 / PLAN 交付物 / P2 待办核对）。
- 唯一未判通过项：**P1-14（nginx 限流）记为“部署时实测 429 才算落地”**，本次不判它通过（见 §6）。
- 已知边界（不阻塞）：P1-11 的 4 个搜索列表页仍为动态路由（框架语义，复审已披露）；P2 11 条仍在待办。

## 一、测试 / 类型 / 构建（新鲜命令）

| 项 | 命令 | 结果 |
|---|---|---|
| 测试 | `npx vitest run`（01:26:30 UTC） | **13 文件、83 测试全部通过**，0 失败 |
| 类型 | `npx tsc --noEmit` | exit 0，0 报错 |
| 构建 | `npm run build` | exit 0；`.next/standalone/server.js` 存在；路由表 21 页：`/` ○ 1h、3 个详情页 ● SSG 1h、`/creators` `/recruits` ○ 1h、4 个搜索列表页（`/announcements` `/courses` `/influencers` `/jobs`）ƒ 动态、9 个后台页 ƒ 动态 |

## 二、种子对账：110 人，与四表一致

- 四表行数（`grep -cE '^\| [0-9]+ \|'`）：美业 27、美妆 26、旅游 27、生活 30。
- 库内 `source='seed-v2'` 计数：`meiye 27 / meizhuang 26 / lvyou 27 / shenghuo 30`，合计 110，全部 `status='published'`。
- 姓名级比对（逐表解析 Markdown 账号名 vs 库内同赛道姓名集合）：四赛道 `missing=[] extra=[]`，`NAMES_MATCH=true`。

## 三、本地 standalone 服务实测（:3002，`--max-old-space-size=128`）

起服：`NODE_OPTIONS=--max-old-space-size=128 node.next/standalone/server.js`，`Ready in 325ms`。

| 路由 | 状态码 |
|---|---|
| `/`、`/announcements`、`/announcements/sample-ann-1`、`/courses`、`/courses/sample-course-1`、`/creators`、`/influencers`、`/apply`、`/jobs`、`/recruits`、`/recruits/sample-recruit-1`、`/auth/signin`、`/auth/signup`（13 个前台路由） | 全部 **200** |
| `/sitemap.xml`、`/robots.txt`、`/feed` | 全部 **200**；sitemap 15 个 `<loc>`，XML 可解析；feed 2 个 `<item>`（与 2 条已发布公告一致），XML 可解析；robots 含 `Disallow: /admin /auth /api` 与 Sitemap 行 |
| `/api/health` | **200**，body `{"status":"ok"}` |
| `/admin`（未登录） | **307** → `http://127.0.0.1:3002/auth/signin` |

## 四、P0 关键项真实库探针复现（临时脚本，跑完已删）

探针数据前缀 `vf-*` / `VF*`，跑完清理，复核残留 0 行（Announcement/Application/Influencer/User/AuditLog/Recruit/Course 均为 0）。

- **P0-1 发布 6 类型**：`publishContent` 各调一次真实库，公告/课程/博主/岗位/达人 → `published`，招募（`full` 起）→ `open`。**6/6 通过**。
- **P0-5 草稿 404**：新建草稿公告 `vf-draft-ann`（标题/正文含唯一标记），HTTP `GET /announcements/vf-draft-ann` → **404**，响应体标题/正文命中均为 0；对照已发布 `sample-ann-1` → 200，不存在课程 id → 404。**通过**。
- **P0-7 并发抢名额**：招募 `needCamera=2`，3 个申请并发 `reviewApplication(..., "approved",..., "camera")` → **恰好 2 成功、1 失败**（`该招募出镜达人名额已招满`），`gotCamera=2`、`status=full`、通过审核的申请数恰好 2。**通过**。

## 五、PLAN.md 12 个任务交付物核对

逐项查文件存在：Task 1 骨架（`next.config.ts` 含 standalone）、Task 2 schema、`src/lib/db.ts`、Task 3 `auth.ts`/登录注册页/`admin/layout`、Task 4 `publish/review/recruit/audit/seo.ts`、Task 5 首页、Task 6 公告/课程前后端、Task 7 博主/达人库/招聘/招募、Task 8 申请表单与下架 Action、Task 9 sitemap/robots/feed、Task 10 后台 9 页 + `admin.ts` + 下架待办页、Task 11 `seed.ts` + `deploy/aibvt.service` `deploy.sh` `rollback.sh`、Task 12 `docs/ACCEPTANCE-2026-11-10.md`。**12/12 均有交付物**。测试文件 13 个（+ `setup-env.ts`）。

## 六、P1-14（nginx 限流）：本次不判通过，部署时实测 429 才算落地

- `deploy/nginx-aibvt-rate-limit.conf`：`limit_req_zone` 已定义（登录/注册 5r/m、申请 10r/m），但 4 条 location 层 `limit_req` **全是注释**（第 16–19 行）。
- `deploy/deploy.sh` 第 5 步只传文件 + `nginx -t`，并自带说明“location 层 4 行须手工加进 server 块”。
- 应用层兜底存在（`submitApplication` 同一邮箱 1 小时最多 3 次），但这不是 nginx 限流。
- **部署阶段必做**：把 4 条 location 加进 `www.aibvt.com` 的 server 块，`nginx -T` 确认已含 `limit_req`，对登录接口打 6 次以上确认返回 429。

## 七、P2 11 条：确认仍在待办，未被宣称修完

逐条亲手复核原位置，11/11 仍在原地；修复台账 `.ledger/fix-2026-11-10.md:27` 明确写“P2 11 条未修”。

| # | 现状确认 |
|---|---|
| P2-1 | `src/lib/seed-parse.ts:37` 的 `followerText` 三元仍是旧写法 |
| P2-2 | 后台 9 个列表页仍各写 `take: 20`，重复结构未抽 |
| P2-3 | `src/app/announcements/page.tsx:22` 搜索分支 `findMany` 仍无 `take/skip`（仅 SQL `LIMIT 20` 兜住） |
| P2-4 | 同文件 `catch { items = [];}` 静默吞错仍在 |
| P2-5 | 后台列表仍只有 `take: 20` 无翻页（`src/app/admin/courses/page.tsx:12`） |
| P2-6 | CSP 仍含 `style-src 'unsafe-inline'`、`img-src … https:`（`next.config.ts:17`） |
| P2-7 | `deploy/deploy.sh:13` 的 `pg_dump` 仍未指定 host/密码来源 |
| P2-8 | `src/app/recruits/[id]/page.tsx:55` 仍有无 action 的 `<button disabled>` 死按钮 |
| P2-9 | `src/app/sitemap.ts` 仍未滤 `isSample`；`src/app/feed/route.ts:11-15` 仍把示例收进 RSS（仅标题加） |
| P2-10 | `prisma/seed.ts:49` 示例公告仍是 `sourceUrl: ""` + 固定日期 `2026-11-09` |
| P2-11 | `package-lock.json` 仍是 npm；`~/workspace/aibvt` 仍非 git 仓库 |

## 八、等部署/用户定的事

1. P1-14：部署时谁负责把 4 条 location 层 `limit_req` 加进服务器 nginx server 块，并实测 429（只跑 `deploy.sh` 不够）。
2. P1-11：4 个搜索列表页长期动态是否接受（部署后看 412MB 服务器负载再定）。
3. P0-2 语义：招募“下架 = 置 full”（前台仍可见、置灰），如下架应当前台不可见须另改。
4. P2 11 条：上线后小版本修，不阻塞本次验收。
5. 部署前置（PLAN Task 11，未在本阶段做）：服务器加 swap、Postgres 瘦身、部署前备份 + `pg_dump`、回滚演练、内存目标 Node 常驻 ≤150MB。
