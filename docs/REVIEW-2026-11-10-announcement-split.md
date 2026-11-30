# 公告拆分与首页补满 上线验收（2026-11-10）

> 时间均为北京时间（CST）。服务器：Lightsail jack，ubuntu@13.193.174.233。

## 结论

- **上线成功**：首页公告拆成新闻公告 / 最新政策两块各 3 条；招聘 3 个、招募 3 场，一行补满。
- **测试**：连测试库（SSH 隧道 5433 → aibvt_test）全量 187/187 通过（轮播 180 + 拆分 7）。
- **构建**：`tsc --noEmit` 通过；本地 build 成功。

## 改动

- 种子 `prisma/seed.ts`：新建分类新闻公告（`sample-cat-ann-1`）、最新政策（`sample-cat-ann-2`）；4 条新公告、1 个岗位（短视频剪辑岗）、2 场招募（崇安寺商圈探店、蠡湖景区旅拍），均为拟真内容、`isSample=false`；旧分类“平台政策”从种子去掉。
- `src/lib/home.ts`：`getHomeSections` 增加 `newsAnnouncements` / `policyAnnouncements`（按分类名、published、take 3）；`announcements`（take 4）保留。
- `src/app/page.tsx`：“最新公告”一区改为新闻公告、最新政策两区。
- 后台无改代码：`listAnnouncementCategories` 只列 scope=announcement，新分类进库后筛选/新建自动出现。
- 归类 SQL：`~/workspace/aibvt/announcement-split-2026-11-10.sql`（ann-1→最新政策、ann-2→新闻公告、删 sample-cat-ann-0）。

## 提交

- `feat: seed announcement split categories and fill content`
- `005b2f8` feat: split homepage announcements into news and policy sections

## 部署

- 部署前备份：`/var/backups/aibvt/app-20261110072919.tar.gz`、`aibvt-20261110072925.dump`。
- 生产跑全量种子（幂等，只新增不覆盖）+ 归类 SQL；rsync standalone（`--exclude=.env --exclude=public/ --exclude=uploads/`）、static、public/；生产 `.env` 未动（`127.0.0.1:5432` 出现 1 次、无开发口令）；nginx 未重装。
- 清 `.next/server/route-cache` 后重启，`/api/health` 200，服务 active。
- 注意：生产跑种子时末尾 110 人对账抛错（生产达人 120 人，见下节），但抛错发生在 `seedSamples()` 之后，新内容已入库，不影响本次部署。

## 线上新鲜验证（https://www.aibvt.com，200，50,660 字节，h1 唯一）

| 区块 | 内容 |
|---|---|
| 新闻公告（3） | 校园探店活动回顾：南长街周末探店、红薯商书院首期达人训练营开营、创作者认证流程说明 |
| 最新政策（3） | 本地生活商家入驻资料清单说明、小红书本地生活新规解读、小红书社区规范要点梳理：达人发笔记前必读 |
| 招聘（3） | 短视频剪辑岗、校园大使岗、内容运营岗 |
| 招募（3） | 周末探店招募、崇安寺商圈探店招募、蠡湖景区旅拍招募 |
| 轮播 | hero-carousel 在页，2 张种子图在页 |
| `/admin/announcements`、`/admin/carousel` 未登录 | 均 307 跳登录 |

## 须知（正式上线前必须换真实内容）

- 本次新增的 4 条公告、1 个岗位、2 场招募均为拟真占位（`isSample=false`、前台不标，按 2026-11-10 用户定规则）：人名均为虚构常用名；公告 sourceUrl 一律暂指 `https://www.xiaohongshu.com`，未编假原文链接；正文未编具体官方文号；日期均为真实日历日期（2026-11-06 至 2026-11-22）。正式上线前须换成真实内容。
- 旧分类“平台政策”已删，线上公告分类只剩新闻公告、最新政策。

## 遗留问题

- 生产达人库 120 人，种子对账只认 110 人：生产跑 `npm run seed` 会在末尾抛“库内达人总数须为 110，实得 120”（试点替换多出的 10 人，种子外数据）。本次抛错在内容入库之后，不影响部署；但种子 110 硬校验已与生产现状脱节，建议后续把校验改成“≥110 且与库内快照一致”或更新种子到 120 人。
- 测试库曾有 2 条 `vfy-` 前缀的验证测试残留招募，已清（DELETE 2），测试库招募回到 3 场；生产库无此残留。
