# 校园达人平台架构

后端和网站使用 Next.js 15、React 19、TypeScript、Prisma 6 和 PostgreSQL。微信小程序使用原生框架，生产 API 地址为 `https://api.aidpt.com`。网站域名为 `xhskol.com`。

## 生产部署

- 阿里云青岛轻量应用服务器运行 Nginx 和 systemd。Nginx 终止 HTTPS，向 Next.js standalone 进程反代。
- 阿里云 OSS 存储视频和业务文件。私有资料通过鉴权接口读写。
- 阿里云短信提供验证码。发信和发码凭据配置在服务端，变量见 `.env.example`。发布前运行 `npm run check:env`。
- `/api/health` 用于健康检查。`/metrics` 提供受管理员认证保护的进程指标。告警配置需在阿里云监控端完成。
- 部署前在独立测试库运行 `prisma migrate deploy`，再构建。切换线上版本时保留可回滚版本并检查 HTTPS、登录和健康接口。

## 数据与权限

小程序接口位于 `src/app/api/v1`，统一返回 `{code,message,data}`。网站后台写操作使用 Server Actions。鉴权检查生效账号和业务角色，公开达人查询排除隐藏素人。订单、助学金和培训补贴分别记账，金额使用整数分。

订单管理员可在后台确认状态并生成已结束月份的结算单。助学金脚本接收已核验的周榜 JSON，结构为 `{period,entries:[{noteId,influencerId,isOriginal,publishedAt}]}`，榜单顺序由导出文件确定。培训名单在后台按行导入，提交报名和开通账号是两步。

严格 CSP 目前以 Report-Only 下发。生产强制策略切换前需要验证 Next.js 页面内联脚本、运行时样式与站内图片来源。
