# aibvt.com MVP 验收报告（本地，2026-11-10）

> 只记新鲜验证证据。本阶段按父任务指令不部署、不碰生产服务器；线上验证（IP 直连全站、回滚演练、内存实测于服务器）留待下一阶段。验收结论由下一阶段 verification-before-completion 复核，本报告不称“完成”。

## 结论（本地证据）

- 12 个任务的代码与文件全部落地于 `~/workspace/aibvt/app/`（应用代码），`docs/`、`assets/` 与方案文件未动。
- 本地全量测试：`npx vitest run` → 11 个文件、60 个测试全部通过（2026-11-10 16:54，最后一次全量）。
- 本地构建：`NODE_OPTIONS=--max-old-space-size=2048 npx next build` → Compiled successfully，`.next/standalone/server.js` 存在（81MB）。
- 本地数据库：PostgreSQL 16（本机 apt 安装，仅供本地验证），`prisma migrate deploy` 应用迁移 `20261109164508_init`；`searchVector` 生成列 + GIN 索引经 `\d` 与 `pg_indexes` 实查存在。
- 种子导入：`npm run seed` 跑两次均对账通过：美业 27 / 美妆 26 / 旅游 27 / 生活 30，合计 110；直链 12 条、待复核 98 条；无公开粉丝来源跳过 0 条；跨赛道重复 0 条；重跑计数不变（幂等）。
- 本地 standalone 服务（:3002，`NODE_OPTIONS=--max-old-space-size=128`，接真实种子库）：`/api/health` 返回 `{"status":"ok"}`；`/`、`/announcements`、`/courses`、`/creators`、`/influencers`、`/jobs`、`/recruits`、`/apply`、`/auth/signin`、`/sitemap.xml`、`/robots.txt`、`/feed` 全部 200；`/admin` 未登录 307 到 `/auth/signin`；常驻内存 RSS 约 135MB（目标 ≤150MB）。
- 真实登录流程（curl 走 NextAuth CSRF + 凭据回调）：super_admin 登录 302 成功，`/admin` 200；member 登录 302 成功，`/admin` 307 被拒；`UntrustedHost` 报错已修（`trustHost: true`），新日志中无此报错。
- SEO 三件套：sitemap.xml / feed 均经 Python `xml.etree` 解析通过；feed 含示例前缀；全站每路由 h1 ≤1（测试覆盖）。
- 搜索：`searchVector @@ to_tsquery('simple', '小红书:*')` 在库内实查命中；`/announcements?q=小红书` 端到端返回示例公告。

## 各任务完成情况

| 任务 | 状态 | 证据 |
|---|---|---|
| 1 工程骨架 standalone | 代码完成，本地构建通过 | `next build` 成功；`.next/standalone/server.js` 存在；:3002 起服 |
| 2 Prisma schema 与迁移 | 完成 | 11 个 model；迁移已应用；searchVector + GIN 实查 |
| 3 认证与权限守卫 | 完成 | 测试 5/5；真实登录流程验证通过 |
| 4 深模块 | 完成 | 测试 8/8；示例标记保护、拒绝须原因、招满判定 |
| 5 首页与公共组件 | 完成 | 测试 3/3；ISR 3600；首页实测含真实数据 |
| 6 公告与培训前台 | 完成 | 测试 4/4；tsvector 搜索端到端验证 |
| 7 博主/达人库/招聘/招募 | 完成 | 测试 5/5；待复核 98 条前台不展示链接 |
| 8 申请表单与下架通道 | 完成 | 测试 6/6 |
| 9 SEO 三件套与安全头 | 完成 | 测试 6/6；XML 可解析；安全头在 next.config.ts |
| 10 后台发布与审核 | 完成 | 测试 5/5；真实 super_admin 进后台 200 |
| 11 种子导入与部署 | 种子完成；部署脚本只写文件未执行 | 种子两次对账通过；`deploy/` 三文件齐全；服务器步骤未做 |
| 12 整站验收 | 本地部分完成 | 本报告；Impeccable 逐页审修与线上验证未做（下一阶段） |

## 本阶段修掉的 3 个实测缺陷

1. NextAuth `UntrustedHost`：`trustHost: true`；另补 session 回调写 `user.id`（否则 `requireRole` 取不到 id，后台恒 307）。
2. 中文全文搜索失效：`simple` 配置不分词，`plainto_tsquery` 精确匹配不到整词词素；改为前缀 `to_tsquery('simple', '词:*')`，仍走 GIN 索引；列表页搜索已接 tsvector 查询。
3. 构建 OOM：误把服务器运行期 `--max-old-space-size=128` 套到本机构建；构建改 2048，128 只用于 systemd 运行期（`deploy/aibvt.service`）。

## 未完成 / 偏离计划

- Task 11 Step 4–5（服务器 swap、Postgres 瘦身、rsync 部署、IP 直连全站验证、回滚演练）与 Task 12 Step 2–3（Impeccable 逐页审修、线上新鲜验证）未做：父任务明令本阶段不部署、不碰生产服务器。
- PLAN 要求 `pnpm`：本机无 pnpm，改用 npm（`package-lock.json`）；命令等价，产物等价。
- PLAN 要求 git commit：`~/workspace/aibvt` 非 git 仓库，未伪造提交；以文件 + 测试/构建证据为准。
- 本地 Postgres 为验证用现装（apt postgresql-16），与服务器无关；本地 `.env` 含开发用密码 `aibvt-dev-only`，仅限本机，部署前须换真值（`.env` 已在 `.gitignore`）。
- 测试账号 `admin-test@aibvt.local` / `member-test@aibvt.local` 已从本地库删除（DELETE 2，剩余用户 0）。
- 达人库计数口径差异：主记忆有“114 人/美妆 30”一说，但磁盘 v2 四表实测为 110 人/美妆 26；本次按父任务与 PLAN/ARCH（110 人）对账通过，114 的口径须用户/内容方澄清。
- 达人库 98 条待复核：前台不展示其代表作链接、标“待复核”；上线前须 App 内复核（D6）。
- 申请审核通过自动建达人库时：Application 表无 platform 字段，平台由账号链接推断、推断不出默认小红书；招募 `got_*` 计数不由申请审核自动加（申请无名额类别字段），须后台按实际审核结果维护。

## 交给测试/审查阶段的注意事项

1. 先做 Impeccable 逐页 critique/audit（13 个前台路由），只修 P0/P1；设计默认 ui-ux-pro-max。
2. 部署前在服务器上 `ss -tlnp` 复核 :3002 未被占；按 `deploy/deploy.sh` 流程走，先备份再传 standalone；首个 super_admin 须在库里手动建（种子不建管理员）。
3. 域名验证须等 DNS 改后；上线后提交 Google Search Console / Bing Webmaster Tools；百度收录可能慢（无 ICP、海外服务器）。
4. 构建须在本机做（`next build` 实测在 128MB 上限下 OOM），只传 standalone；服务器运行期保持 `NODE_OPTIONS=--max-old-space-size=128`。
5. Prisma 引擎下载在本机网络下多次 ECONNRESET：引擎已手动下载到 `~/.cache/prisma/` 与 `node_modules/@prisma/engines/`（含 `.sha256` 校验文件）；换机器/清缓存后须重下，见 ledger 记录。
6. 虚拟机中途重置过一次（uptime 归零，系统级 Postgres 丢失，`~` 下文件全在）：本地验证环境是易失的，重要结论以本报告与测试为准，不要依赖本机 Postgres 常驻。
