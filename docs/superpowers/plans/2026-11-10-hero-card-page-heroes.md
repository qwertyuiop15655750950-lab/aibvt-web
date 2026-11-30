# 计划：首页 Hero 按截图改圆角红卡+深酒红框，六个列表页加红色头块（2026-11-10）

## 需求
用户发截图（`~/workspace/user/media_library/image/-1.png`，2964×750）：红色 Hero 块带圆角、左右留边、不是满屏通栏；右侧照片外是深酒红厚画框（约 #5E0A14，实测采样 #6c111d，同系），不是白框。另：公告页、培训页、博主页、达人库、招聘页、招募页都应有这样的红色一块，现在白底太单调。

## Ruling（与上轮冲突，以截图为准）
上轮（2026-11-10 16:27）按用户“白边画框”做了白底 12px 框；本次截图为深酒红约 20px 框，画框由白改深酒红。交付时写明，如用户要白框可再改回。

## 改动
1. 首页 Hero（`src/app/page.tsx` 结构不动，只改 `src/app/globals.css`）：
   - `.hero`：不再满屏红底，改白底（`background:var(--bg)`）+ 上下留距（`padding:28px 0 10px`）。
   - `.hero-in`：成为圆角红卡（`background:var(--red)`、`border-radius:24px`、`padding:52px 40px 46px`），左右留边来自 `.wrap`（max-width 1180 + 居中）；等高布局（`align-items:stretch`）保持。
   - `.hero-logo`：白底 12px 改深酒红画框（`background:#5E0A14`、`padding:20px`、`border-radius:12px`），`height:100%` 等高保持。
   - `.hero-carousel`：背景由 `#fff` 改 `#5E0A14`，内层圆角 10px→8px；轮播逻辑（5 秒/圆点/箭头/悬停暂停）不动；回退静态 LOGO 的 `img` 圆角同样 10px→8px。
   - 手机（≤760px）：`.hero` 留距收窄；`.hero-in` 圆角 20px、`padding:36px 24px 32px`；文字在上、轮播在下全宽 3:2，深框保留。
2. 六个列表页加红色头块：新增共享组件 `src/components/page-hero.tsx`（`{title, sub}`，`sub` 为 ReactNode），渲染 `<div className="page-hero"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>`；CSS `.page-hero` 红底圆角卡片（`background:var(--red)`、`border-radius:24px`、`padding:36px 40px`、`margin:28px 0 10px`，白字标题 30px/800 + 副标题 rgba 白 15px）；手机 `padding:28px 24px`、标题 24px、圆角 20px。
   - 替换六页的 `<div className="page-head">` 为 `<PageHero>`：announcements（公告中心）、courses（培训课程）、creators（博主版块）、influencers（达人库，副标题为带计数的 JSX，原样传入）、jobs（招聘公告）、recruits（达人招募）。标题副标题文案原样不动；搜索/筛选/列表逻辑不动。
   - `.page-head` CSS 保留：详情页（`[id]/page.tsx`）与 my-applications 仍在用。
   - Ruling：PageHero 用 `h1`（原 page-head 用 `h2`）。`tests/seo.test.ts` 要求每页至多一个 h1；PageHero 是共享组件（不在 page.tsx 内计数），六页各得恰好一个 h1，其余内容无 h1，全量测试验证。
3. 不动：轮播图（2 张校园合影）、公告 tabs、培训/招聘/招募数据与顺序。

## 验证
- TDD：`tests/hero-card-page-heroes.test.ts` 先写先失败；同时更新 `tests/hero-size.test.ts` 白框断言为深酒红框（被截图决定取代，注释写明）。
- 全量 vitest（测试库 aibvt_test）+ `tsc --noEmit` + 本地 build 通过。
- 部署：deploy.sh 流程，先备份，rsync `--exclude=.env --exclude=public/ --exclude=uploads/`，绝不用 `--delete-excluded`；部署后清 route-cache 再重启。
- 线上：`/` 及六个列表页均 200；首页为圆角红卡+深酒红框；六页顶部均为红色头块、标题副标题与原来一致；桌面+手机各验。
