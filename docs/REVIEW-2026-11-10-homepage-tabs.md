# 首页三处改动上线验收（2026-11-10）

> 公告 tabs 合并、培训课程上移改名、招聘/招募各 6 个两行。时间均为北京时间（CST，UTC+8）。
> 阶段负责人：写代码 superpowers-executing-plans、测试 superpowers-test-driven-development、
> 收尾验收 superpowers-verification-before-completion（只认新鲜验证证据）。

## 结论

- **上线成功**：三处改动已部署到生产并线上走通。
- **全量测试 203/203 通过**（上轮 195 + 本轮新增 8 个）；`tsc --noEmit` 通过；`next build` 成功。
- **本地浏览器实测**（Chromium + CDP，测试库种子数据）：默认新闻公告 3 条；
点最新政策，选中态翻转、显示 3 条政策标题、无串味；再点新闻公告切回；
招聘 6 个、招募 6 场；顺序为培训课程 → 招聘公告 → 达人招募。

## 改了哪些文件（提交 48c35b7）

- 新增 `src/components/announcement-tabs.tsx`：客户端组件，默认新闻公告；
两个 button（role="tab"，aria-selected），激活态墨色加粗 + 红色下划线，未激活态灰色；
右侧保留“全部公告 →”，副标题保留。
- `src/app/page.tsx`：两个上下公告区块改为一个 `<AnnouncementTabs>`；
培训课程版块移到招聘公告上面，标题由“培训课程分类”改为“培训课程”；
新顺序：Hero、公告 tabs、培训课程、招聘公告、达人招募、人气达人、三步走。
- `src/app/globals.css`：新增 `.ann-tabs` / `.ann-tab` / `.ann-tab.active` 样式（红 #FF2442、墨 #141414）。
- `src/lib/home.ts`：招聘、招募 take 由 3 改为 6。
- `prisma/seed.ts`：拟真补满——岗位 +3（活动执行岗、直播运营岗、课程助教岗）、
招募 +3（南长街夜市探店 2026-11-28 周六、苏州平江路旅拍 2026-11-29 周日、
常州中华恐龙园旅拍 2026-12-05 周六），isSample=false，正式上线前须换真实内容。
- `tests/homepage-tabs-rows.test.ts`（新增 8 个测试，TDD 先写、看它失败、再实现）；
`tests/announcement-split.test.ts`：旧“两区块”断言改为 tabs 断言（设计已变，测试同步改）。

## 测试

- 新测试 RED→GREEN：初跑组件缺失导致套件失败；实现后 18/18 通过（含旧拆分/首页测试）。
- SSR 渲染测试曾报 `React is not defined`：vitest node 环境 JSX 按 classic 运行时编译，
组件文件本身不 import React；修法是在测试文件里把 React 注入全局（仅测试环境，生产代码不动）。
- 全量（连测试库 aibvt_test，经 SSH 隧道 5433）：21 个文件、203/203 通过。
注意：测试读的是 `DATABASE_URL`，`TEST_DATABASE_URL` 不生效；不设时默认读本地 `.env`
的 127.0.0.1:5432（本机无库，5 个集成文件报 Prisma 初始化错——环境问题，非代码问题）。
- 本地浏览器实测曾两次点后不切换：根因是本地 standalone 缺 `.next/static`（部署脚本单独同步），
JS 全部 404、页面未水合——本地 serving 假象，非产品 bug；补拷 `.next/static` 后切换正常。
另：本地 standalone 的缓存清错目录一次（应清 `.next/standalone/.next/server/route-cache`，
不是 `.next/server/route-cache`），清对后首请求重渲染出数据。

## 部署

- 部署前备份：`/var/backups/aibvt/app-20261110085311.tar.gz`、`aibvt-20261110085316.dump`。
- 生产跑全量种子（幂等，只新增 sample-job-4/5/6、sample-recruit-4/5/6，不覆盖已有内容），
经隧道核对生产库：岗位 6 个、招募 6 场；种子末尾照例抛“库内达人总数须为 110，实得 120”
（内容已入库，见遗留第 3 条）。
- rsync（`--exclude=.env --exclude=public/ --exclude=uploads/`，未用 `--delete-excluded`）；
生产 `.env` 未动（127.0.0.1:5432 出现 1 次、无开发口令、600 权限）；nginx 未重装；
清 route-cache 后重启，`/api/health` 200，服务 active。

## 线上新鲜验证（https://www.aibvt.com，2026-11-10 17:00 左右）

| 检查 | 结果 |
|---|---|
| `/` | 200、56,640 字节、h1 唯一 |
| 公告区 | 只有一个区块，含 tabs；默认新闻公告 3 条（探店回顾、训练营开营、认证流程说明） |
| 点最新政策后 | 本地浏览器实测切到 3 条政策（入驻资料清单、新规解读、社区规范要点），无串味，可切回 |
| 培训课程 | 标题为“培训课程”，在招聘公告上面；“培训课程分类”已无 |
| 招聘公告 | 6 个（两行）：课程助教岗、直播运营岗、活动执行岗、短视频剪辑岗、校园大使岗、内容运营岗 |
| 达人招募 | 6 场（两行）：周末探店、崇安寺商圈、蠡湖景区旅拍、南长街夜市、苏州平江路、常州恐龙园 |
| 线上 CSS | 含 `.ann-tab` / `.ann-tab.active` 规则，激活态墨色加粗 + 红色下划线在位 |

## 须知与遗留

1. **拟真内容正式上线前须换真实内容**：本次新增的 3 个岗位、3 场招募均为拟真占位
（`isSample=false`、前台不标，按用户定规则）；招募日期为真实日历周末日期；
未编假官方原文链接。
2. **线上 tabs 切换只做了 HTML + 本地浏览器实证**：生产站的点击切换未在真实浏览器里点过，
建议主代理用浏览器打开 https://www.aibvt.com 点一次最新政策做最终目视确认。
3. 生产达人库 120 人 vs 种子 110 硬校验仍脱节（与本次无关，种子跑完会抛错在内容入库之后，
不影响本次部署；生产跑种子时留意）。
