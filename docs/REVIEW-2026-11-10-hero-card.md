# 验收：首页 Hero 按截图改圆角红卡 + 六列表页红色头块（2026-11-10）

## 结论
- 首页 Hero 已按用户截图改为圆角红卡（左右留边、非通栏），右侧画框由白改深酒红 `#5E0A14`。
- 六个列表页顶部均已换成红色头块（共享组件 `PageHero`），标题副标题文案原样未动。
- 测试 217/217、tsc 通过、本地构建通过；本地桌面+手机实测通过；线上验证见下。

## 画框颜色改动（与上轮冲突，以截图为准）
- 上轮按用户“白边画框”做的是白底 12px；本次用户截图里是深酒红厚画框，实测采样 `#6c111d`，任务给定约 `#5E0A14`，采用 `#5E0A14`。
- 如用户要白框，可再改回。

## 改了哪些文件
- `src/app/globals.css`：`.hero` 改白底；`.hero-in` 成圆角红卡（红底 `#FF2442`、圆角 24px、左右留边）；`.hero-logo` 改深酒红框（`#5E0A14`、padding 20px、圆角 12px、等高保持）；`.hero-carousel` 背景改 `#5E0A14`、圆角 8px；回退静态 LOGO 的 img 圆角 8px；手机端 `.hero-in` 加 `margin:0 20px` 留边（本地实测发现初版贴屏边后补修，见下）。
- `src/components/page-hero.tsx`（新增）：共享红色头块 `{title, sub}`，红底圆角 24px、白字标题 30px/800 + 副标题。
- 六页的 `.page-head` 换成 `<PageHero>`，文案原样：`announcements`（公告中心）、`courses`（培训课程）、`creators`（博主版块）、`influencers`（达人库，副标题为带计数的 JSX 原样传入）、`jobs`（招聘公告）、`recruits`（达人招募）。`.page-head` CSS 保留（详情页与 my-applications 仍在用）。
- `tests/hero-card-page-heroes.test.ts`（新增，14 个测试）：含手机端留边断言。
- 不动：轮播图（2 张校园合影）、公告 tabs、培训/招聘/招募数据与顺序、轮播逻辑（5 秒/圆点/箭头/悬停暂停）。

## 提交
- `6032b86` feat: 首页 Hero 按截图改圆角红卡+深酒红框，六个列表页加红色头块 PageHero
- 本次补修手机留边后另有提交（见 git log）

## 测试
- `npx vitest run`：22 个文件、217/217 通过（216 + 新增手机留边 1 个）。注意：必须带测试库 `DATABASE_URL`（隧道 5433 → aibvt_test）跑；不带会连本地 5432（本机无库）导致 5 个 DB 文件失败。
- `npx tsc --noEmit`：通过。
- `NODE_OPTIONS=--max-old-space-size=2048 npx next build`：通过。

## 本地实测（standalone 127.0.0.1:3002，测试库 aibvt_test，CDP 量测 + 截图）
桌面 1280×900：
- `.hero-in`：x=43、1180×339、背景 `rgb(255,36,66)`、圆角 24px；文字列 668×241、图框列 401×241，等高；h1 计数 1；无横向溢出。
- `.hero-logo`：背景 `rgb(94,10,20)`（#5E0A14）、padding 20px；轮播 361×201、背景 #5E0A14、圆角 8px，照片正常显示（2 张校园合影其一）。
- 公告页 `.page-hero`：1140×152、红底、h1“公告中心”、副标题原样、h1 计数 1。
手机 390×844：
- `.hero-in`：x=20、宽 350（左右各留 20px）、圆角 20px；文字在上、轮播在下 262×175（3:2）、深框保留。
- 六个列表页本地 curl 均含 `page-hero`，h1 各 1 个：公告中心 / 培训课程 / 博主版块 / 达人库 / 招聘公告 / 达人招募。

## 本地验证中遇到并解决的环境问题（非代码 bug）
1. 本地 standalone 缺 `.next/static/`（构建不拷进去），CSS/JS 404、无样式。修法：`cp -r .next/static .next/standalone/.next/static` 后**重启**服务才生效（只拷不重启仍 404）。
2. 构建期预渲染是空数据（本地构建时连不上库）→ 首屏回退静态 LOGO，且大 intrinsic 图片把 grid 列宽挤成反的（文字 394/图框 674）。清掉 `route-cache` + `.next/server/app/*.html|*.meta|*.rsc` 后重渲染即恢复正常（文字 668/图框 401）。线上部署后按 deploy.sh 清缓存即可，不受影响。
3. 服务器 Postgres `max_connections=20`（超小实例），本地 standalone 默认池 + 生产 + vitest 并行会挤爆连接，`getHomeSections` 抛错、页面 catch 后静默变空数据。本地服务改用 `DATABASE_URL` 加 `connection_limit=3&pool_timeout=20` 后正常。生产不受影响（线上首页一直有数据）。
4. 手机端仍有横向溢出 `scrollWidth 477 > 390`，元凶是顶部导航最后两个链接（`招聘/招募`）超出视口——**改动前就存在**，与本次 Hero/头块无关，未修，待另行处理。

## 线上验证（2026-11-10 09:35 UTC / 17:35 CST，部署后）
HTTP（公网，从本机直接 curl）：七页全部 200，新构建已上线。
- `/`：200、56,640 字节，含 `hero-carousel`、`slide-2`、3 条公告。
- `/announcements` 200（17,538）、`/courses` 200（18,763）、`/creators` 200（17,888)、`/influencers` 200（47,090）、`/jobs` 200（21,674）、`/recruits` 200（58,522）；六页均含 `page-hero`，h1 各 1 个：公告中心 / 培训课程 / 博主版块 / 达人库 / 招聘公告 / 达人招募。
- 服务器本机 Host 头直连 Next（127.0.0.1:3002）七页同样全部 200、标记一致；`systemctl status` 健康检查 `{"status":"ok"}`。

### ⚠️ HTTPS 未能验证——线上 443 缺 aibvt 配置（部署前就存在，非本次改动造成）
- `https://www.aibvt.com/` 从本机 curl 返回 000（无响应）；服务器本机 `curl -k https://127.0.0.1/` 返回的是 AiDpt 新闻站（标题 `AiDpt.com · 2026-11-10`），六个列表页 404。
- 根因：`/etc/nginx/sites-enabled/aibvt` 只有 `listen 80`（仓库 `deploy/nginx-aibvt-site.conf` 自基线起就是 HTTP-only，注释写“DNS 未改前用 IP + Host 头验证”）；`nginx -T` 里 443 块只有 aidpt.com（×2，含一个 .bak）与 sslip.io，443 请求落到 aidpt 后端（127.0.0.1:3001），对外无响应。
- 证书本身已就绪：`/etc/letsencrypt/live/aibvt.com/`，CN=aibvt.com，有效期 2026-11-09 至 2027-02-07，只是没有 vhost 在用。
- 待决策（未擅自改生产 TLS 配置）：给 aibvt 加 443 server 块（用现成证书、proxy 到 3002，80 跳 443），或跑 `certbot --nginx`。决定后另做。
- 桌面+手机的真实浏览器目视终核仍待用户/父代理做（本环境打不开线上站做视觉确认；本地 CDP 截图已验过布局与颜色）。

## 部署记录
- 部署：`deploy/deploy.sh` 跑到第 4c 步中断（`scp deploy/aibvt.service` 未带 `-i` 密钥，Permission denied）——rsync 已完成、服务未重启。已手动补完：核生产 .env 完好（127.0.0.1:5432×1、无 aibvt-dev-only、600 权限）；带 `-i` 传 service 与两个 nginx 配置；`nginx -t` 通过；清 route-cache + app 缓存；`systemctl restart aibvt`；health ok；nginx reload。建议下次把 deploy.sh 里第 4c、5 步的 scp 也加上 `-i $SSH_KEY`。
- 备份：部署前已按脚本备份到 `/var/backups/aibvt/`（app tar + aibvt/typelens pg_dump）。
