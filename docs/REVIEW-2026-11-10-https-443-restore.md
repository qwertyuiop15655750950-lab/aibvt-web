# HTTPS 443 恢复验收（2026-11-10）

> 紧急修复：HTTPS 全断（curl 000）、HTTP 正常。阶段负责人：排错
> superpowers-systematic-debugging；验收 superpowers-verification-before-completion。
> 时间均为北京时间（CST，UTC+8）。服务器：Lightsail jack，ubuntu@13.193.174.233。

## 结论

- **已恢复**：`https://www.aibvt.com/` 与 `https://aibvt.com/` 均 200（56,640 字节，
  与断网前 HTTP 首页同字节），六个列表页全部 https 200，http 301 跳 https，
  `/admin` 未登录 307 跳登录，证书 CN=aibvt.com、有效期至 2027-02-07，curl 无 `-k` 通过。
- 只改了 nginx vhost（加回 443），未动应用代码、未动生产 `.env`、未动 aidpt.com 配置，
  nginx 只 reload、未 restart；aidpt.com https 仍 200。

## 根因（证据链，非推测）

1. **2026-11-09 19:01 UTC**：`certbot --nginx -d aibvt.com -d www.aibvt.com
   --non-interactive --redirect --expand` 把证书部署到
   `/etc/nginx/sites-enabled/aibvt`（certbot 日志原文：
   "Successfully deployed certificate for aibvt.com to
   /etc/nginx/sites-enabled/aibvt"），给主 server 加了 `listen 443 ssl` +
   证书 + `options-ssl-nginx.conf` + `ssl_dhparam`，并另起一个 80 server 做
   301 跳 https。 renewal 配置 `installer = nginx` 佐证。
2. **2026-11-10 04:18 UTC**：`/var/backups/aibvt/nginx-aibvt-before-bodysize-20261110041849.conf`
   备份的当时线上 vhost 仍含完整 Certbot 443 块——443 此时活着。
3. **2026-11-10 08:40 UTC（16:40 CST）**：access.log 最后一条 https 引荐请求
   `GET /recruits/sample-recruit-3 ... "https://www.aibvt.com/"` 200——443 此时仍活着。
   07:21、07:29、08:25 三次部署的验收文档均写“nginx 未重装”，未跑第 5 步，故未破坏。
4. **2026-11-10 09:32–09:33 UTC（17:32–17:33 CST）**：Hero 红卡部署的 deploy.sh
   跑到第 4c 步中断（`scp deploy/aibvt.service` 未带 `-i` 密钥，Permission denied），
   子代理随后手动带 `-i` 传了 service 与两个 nginx 配置，其中
   `sudo cp /tmp/nginx-aibvt-site.conf /etc/nginx/sites-enabled/aibvt`
   把仓库的 HTTP-only 旧版（自基线起就没有 443，注释写“DNS 未改前用 IP + Host 头验证”）
   拷回线上，抹掉了 Certbot 的 443 块与 80 跳转。证据：
   `/etc/nginx/sites-enabled/aibvt` mtime 正是 09:33 UTC，且修复前与仓库文件
   md5 完全一致（5b6769a7…）；`nginx -T` 里 443 块只剩 aidpt.com（×2）与 sslip.io。
5. **断网表现**：443 上没有 aibvt 的 server，SNI 请求落到 aidpt 的 443，
   证书名 aidpt.com 与 aibvt.com 不匹配，curl（无 `-k`）直接 000、无响应。
   09:36 UTC 的验收文档称“部署前就存在”，是事后推测，与 access.log 的 08:40 https
   命中记录不符——443 是本次手动补传抹掉的，不是部署前就断的。

## 修复（服务器上）

- 修复前备份：`/var/backups/aibvt/nginx-aibvt-http-only-20261110094037.conf`
  （被抹掉的 HTTP-only 版，2,616 字节）。
- 新 vhost = 当前线上文件的全部 location 块（含 `client_max_body_size 20m`）
  + 04:18 备份里的 Certbot 段原样加回：主 server 去 `listen 80`、加
  `listen 443 ssl` + 证书 + `options-ssl-nginx.conf` + `ssl_dhparam`；
  另起 80 server，`if ($host = …) return 301 https://$host$request_uri`，其余 404。
  与 04:18 备份 diff：只差文件头注释与 20m 两处（20m 是之后加的，备份里没有）。
- 安装后 `sudo nginx -t` 通过（aidpt.com 重名 warn 是旧问题：aidpt.com 与
  aidpt.com.bak-typelens-20261105 同名，与本次无关），`grep -c 'listen 443 ssl'`
  为 1；`sudo systemctl reload nginx`（未 restart）。
- 线上文件与仓库 `deploy/nginx-aibvt-site.conf` md5 一致（a989e318…），
  今后第 5 步再拷也不会抹 443。

## 防重犯（仓库）

- `deploy/nginx-aibvt-site.conf`：已更新为含 443 的完整版（与线上一致）。
- `deploy/deploy.sh`：①第 4c、5 步的 scp 全部补 `-i "$SSH_KEY"`（原先缺 `-i`
  正是逼出手动补传的导火索）；②第 5 步拷之前先备份线上 vhost 到
  `/var/backups/aibvt/nginx-aibvt-before-deploy-<时间>.conf`；③拷之后校验
  `listen 443 ssl` 在位，缺失则自动用最新备份回滚 + reload + 退出 1。
  文件头补教训 1f。`bash -n deploy.sh` 语法通过。

## 线上新鲜验证（2026-11-10 17:40 CST，curl，无 `-k`）

| 检查 | 结果 |
|---|---|
| `https://www.aibvt.com/` | 200、56,640 字节 |
| `https://aibvt.com/` | 200、56,640 字节 |
| `https://www.aibvt.com/announcements` | 200、17,538 字节 |
| `https://www.aibvt.com/courses` | 200、18,763 字节 |
| `https://www.aibvt.com/creators` | 200、17,888 字节 |
| `https://www.aibvt.com/influencers` | 200、47,090 字节 |
| `https://www.aibvt.com/jobs` | 200、21,674 字节 |
| `https://www.aibvt.com/recruits` | 200、58,522 字节 |
| `http://www.aibvt.com/` | 301 → `https://www.aibvt.com/` |
| `http://aibvt.com/` | 301 → `https://aibvt.com/` |
| `https://www.aibvt.com/admin` 未登录 | 307 → `https://www.aibvt.com/auth/signin` |
| 证书（openssl s_client） | CN=aibvt.com，2026-11-09 至 2027-02-07 |
| `https://www.aibvt.com/` 无 `-k` | 200 |
| `https://www.aidpt.com/`（未动配置的对照） | 200 |
| 服务器本机 | `/api/health` `{"status":"ok"}`，nginx 与 aibvt 服务 active |

六个列表页字节数与 09:35 UTC 的 HTTP 验证数逐项一致（17,538 / 18,763 / 17,888 /
47,090 / 21,674 / 58,522），说明恢复的是同一份应用内容，不是别的站。

## 提交

- 待提交：`deploy/nginx-aibvt-site.conf`（443 版）、`deploy/deploy.sh`
  （`-i` + 备份 + 443 校验）、本文档。
