# Hero 轮播尺寸调整 上线验收（2026-11-10）

> 时间均为北京时间（CST）。服务器：Lightsail jack，ubuntu@13.193.174.233。
> 阶段负责人：写代码 superpowers-executing-plans、测试 superpowers-test-driven-development、收尾验收 superpowers-verification-before-completion。

## 用户反馈与根因

- 反馈：轮播图小了；图片高度要和红色版块一样高、白边色画框；手机版同时调整。
- 根因：`.hero-in` 是 `align-items:center`，右列只按自身 3:2 高度居中，比左侧文字列矮，红块上下留空，看起来小；轮播本身只有白卡底，没有白边框。

## 改动

- `src/app/globals.css`：
  - 桌面：`.hero-in` 改 `align-items:stretch`；`.hero-logo` 改 `height:100%` + `padding:12px`（白边画框）+ `align-items:stretch`；`.hero-carousel` 去掉桌面端固定 `aspect-ratio`，改 `height:100%`，图片继续 `object-cover` 居中裁切；回退静态 LOGO 的 `img` 同样 `height:100% + object-fit:cover`。
  - 手机（≤760px）：`.hero-logo` 取消 `max-width:340px` 限制，改全宽；`.hero-carousel` 恢复 `aspect-ratio: 3 / 2`（`height:auto`），文字在上、轮播在下；箭头、圆点在框内，不溢出。
  - 注意：手机端规则写成 `.hero .hero-carousel`（特异度高于桌面规则，因桌面规则在文件末尾、同等特异度下会覆盖手机规则；实测构建产物确认）。
- `src/components/hero-carousel.tsx`：`sizes` 由 `(max-width: 760px) 340px, 430px` 改为 `(max-width: 760px) 100vw, 430px`（手机已全宽）。
- `tests/hero-size.test.ts`（新增 8 个测试，TDD 先写测试、看它 7/7 失败、再实现）。

## 副作用（已如实说明）

- 桌面容器变高变窄后，轮播图按 `object-cover` 居中裁切，两侧裁切比 3:2 时多：407×217（约 1.88:1）vs 原图 1.48:1，两侧各裁约 11%。两张校园合影人物居中，实测截图人物完整、无拉伸。

## 测试与构建

- 连测试库（SSH 隧道 5433 → aibvt_test）全量 **195/195 通过**（上轮 187 → 本次先 194（新增 7 个 hero-size 测试）→ 再 195（补 1 个手机特异度测试））。
- `NODE_OPTIONS=--max-old-space-size=2048 npx next build` 成功。
- 本地复现（已构建 CSS + 真实 Hero 结构 + 真实图片，Playwright Chromium 实测）：
  - 桌面 1280×900：文字列与白框列同为 y=52、h=241，上下对齐；白框 431×241、padding 12px；轮播 407×217；无横向滚动。
  - 手机 390×844：文字在上（h=239）、轮播在下全宽 378，白框内轮播 354×236（正好 3:2）；箭头、圆点在框内；无横向滚动。
  - 回退静态 LOGO：桌面同样等高 241、白框 12px；手机按原比例显示，无溢出。

## 部署

- 部署前备份：`/var/backups/aibvt/app-20261110082537.tar.gz`、`aibvt-20261110082542.dump`。
- 无需生产迁移（纯 CSS + `sizes` 属性改动）；rsync standalone（`--exclude=.env --exclude=public/ --exclude=uploads/`）、static、public/；生产 `.env` 未动（`127.0.0.1:5432` 出现 1 次、无开发口令、600 权限）；nginx 未重装。
- 清 `.next/server/route-cache` 后重启，`/api/health` 200，服务 active。
- 提交：`c6ac2eb`（代码+测试）。

## 线上新鲜验证（https://www.aibvt.com）

| 检查 | 结果 |
|---|---|
| `/` | 200，48,834 字节；含 `hero-carousel` 与两张轮播图（含移动端 srcset 640w/750w/828w…，`sizes` 改动已生效） |
| 已部署 CSS | 线上 `/_next/static/css/e2a82314e825c1b0.css` 与本地构建产物逐字节一致；含新规则：`.hero-in` 的 `align-items:stretch`、`.hero-logo` 的 `height:100%` + `padding:12px`、`.hero .hero-carousel` 的 `aspect-ratio: 3 / 2` + `height:auto`、桌面 `.hero-carousel` 的 `height:100%` |
| 本地渲染实测 | 见“测试与构建”一节的 Playwright 实测（桌面等高 241px、手机 3:2、回退等高） |

## 未做（留给主代理的浏览器）

- 线上浏览器实拍：本子代理环境里 Chromium 的 CONNECT 被出口代理拒绝（curl 正常），Playwright 下了 Chromium 也打不开线上站，故线上只做了 HTML + CSS 实证；桌面/手机的最终目视确认需主代理用浏览器打开 https://www.aibvt.com/ 看一眼。
