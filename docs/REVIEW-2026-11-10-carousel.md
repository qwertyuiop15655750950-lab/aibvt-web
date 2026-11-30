# Hero 右侧轮播 上线验收（2026-11-10）

> 时间均为北京时间（CST）。服务器：Lightsail jack，ubuntu@13.193.174.233。

## 结论

- **上线成功**：Hero 右侧白卡已改为 3:2 轮播，种子 2 张校园合影（slide-1 红底横幅未进轮播）。
- **测试**：连测试库（SSH 隧道 5433 → aibvt_test）全量 180/180 通过；本地无库时 99 通过、81 跳过、5 个集成文件报 Prisma 初始化错（环境问题，非代码问题）。
- **构建**：`NODE_OPTIONS=--max-old-space-size=2048 npx next build` 成功，`/admin/carousel` 为动态路由。

## 改动

- 新增 `CarouselSlide` 模型 + 迁移 `20261110190000_carousel_slide`；`public/carousel/` 2 张种子图。
- 新增 `src/lib/carousel.ts`（校验、5 张启用上限、文件存取）、`src/components/hero-carousel.tsx`（5 秒自动轮播、圆点+箭头、悬停暂停）。
- `src/lib/home.ts` 增加轮播查询；`src/app/page.tsx` 接入轮播，空时回退原静态 LOGO 图。
- 后台 `/admin/carousel`（上传/排序/启用/删除，AuditLog），导航已加；`prisma/seed.ts` upsert 2 张种子图。

## 提交

- `8062815` feat: CarouselSlide model, migration, 2 seed images and carousel lib
- `7563148` feat: hero carousel component wired into homepage
- `7b06c25` feat: admin carousel management and seed

## 部署

- 部署前备份：`/var/backups/aibvt/app-20261110072113.tar.gz`、`aibvt-20261110072118.dump`。
- 生产迁移 `20261110190000_carousel_slide` 已应用到生产库 `aibvt`；生产轮播行 2 行。
- rsync standalone（`--exclude=.env --exclude=public/ --exclude=uploads/`）、static、public/；生产 `.env` 未动（`127.0.0.1:5432` 出现 1 次、无开发口令）；nginx 未重装。
- 清 `.next/server/route-cache` 后重启，`/api/health` 200，服务 active。

## 线上新鲜验证（https://www.aibvt.com）

| 检查 | 结果 |
|---|---|
| `/` | 200，44,340 字节；HTML 含 `hero-carousel` 与两张轮播图 URL |
| `/carousel/slide-2-campus-1.png` | 200，MD5 `74cc40403411248e4ae70ca104f449c9`，与种子一致 |
| `/carousel/slide-3-campus-2.jpeg` | 200，MD5 `4d04b77147d9df29c4b856703ba66923`，与种子一致 |
| `/admin/carousel` 未登录 | 307 跳登录 |

## 未做（留给主代理/用户）

- `/admin/carousel` 登录后 200 需浏览器实测（账号 admin@aibvt.com，测试期密码仅用于验证登录，不写入文件）。
- 后台新建第 6 张启用被拒绝：只有单元测试证据（`assertCanActivate` 在 5 张启用时 throw），未做线上实测。
