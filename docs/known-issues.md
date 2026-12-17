# 已知问题与保留例外

> 记录已评估、暂不修复或尚待决定的问题。每条写清现象、证据、当前决定，以及复查条件或截止日期。

## A. 依赖告警：4 个 moderate（已用 override 消除）

**现象**

`npm audit` 曾报 4 个 moderate，实际是同一条依赖链：`astro@7.5.2 → svgo@4.1.0 → css-select / css-what`。

**证据 / 版本**（2026-12-17 本机实跑）

- 修复前 `npm audit`：4 moderate。全部来自 `css-what` 的公告（GHSA-4x64-245j-54h4、GHSA-2xp8-p559-r942、GHSA-9j36-46c5-8qff），经 `css-select → svgo → astro` 汇总为一条链。
- 修复前 `npm ls css-what css-select svgo`：`astro@7.5.2 → svgo@4.1.0 → css-select@6.0.0 → css-what@7.0.0`。
- npm 给出的“修复”是 `npm audit fix --force`，会把 `astro` 从 7.5.2 降到 5.15.9（跨大版本降级），不可用。

**当前决定**

`package.json` 加 `overrides: { "css-what": "8.1.0" }`：只替换有公告的传递依赖，Astro 版本不动。`npm audit` 现为 **0 vulnerabilities**；`npm test`、`npm run build`、`check:dist` 全部通过。

**复查条件**

- `svgo` / `astro` 升级时重跑 `npm audit`；上游已依赖 `css-what >= 8` 时删掉 override。
- 永远不要跑 `npm audit fix --force`。

## B. /birthday/ 的 onsubmit 内联事件被 CSP 拦截

**现象**

旧侧 `/var/www/html` 的生日提醒页使用 `onsubmit="..."` 内联事件。站点 CSP 为 `script-src 'self'`，内联处理函数被浏览器拦截，提交时处理函数不会执行。页面本身不报错，所以不容易察觉。

**证据 / 位置**

- 该页在旧侧 `/var/www/html`，不在本仓库。
- CSP 见 `deploy/nginx/intranet-nav.conf`：`script-src 'self'`，且注释明确 `/birthday/` 不新增 `script-src` 豁免（既有缺陷，走 report-only 记录）。

**当前决定**

现在只记录，不改。下次动旧侧时，把内联代码抽成外部 `.js` 修复。**不放宽 CSP。**

**复查条件**

下次修改旧侧 `/var/www/html` 时一并处理。

## C. HTTPS 8443 证书续期（已定：到期后只用 80）

**现象**

HTTPS 8443 证书 CN=`<server-hostname>`（Let's Encrypt），到期 2027-03-13。原本靠 `tailscale cert` 续期，但 Tailscale 已在内网改造中停用（现走 EasyTier，`<server-ip>`），且该域名当前不可解析。

**证据 / 版本**

- 证书：`/etc/ssl/<server-hostname>.{crt,key}`，到期 2027-03-13；nginx 在 8443 引用（`deploy/nginx/intranet-nav.conf`）。
- gz 上 `tailscaled` 未运行；`<server-hostname>` 当前不可解析（见 `deploy/DEPLOY.md` 第 6 节）。
- 详细流程与状态注记见 [`deploy/证书续期.md`](../deploy/证书续期.md)。

**当前决定**

2026-12-17 用户选定 **A：到期后只用 80 HTTP**。证书到期（2027-03-13）前 8443 照常；到期后移除 8443 监听与证书引用，入口与工具改用 80。届时 nginx 改动需同步 `deploy/nginx/intranet-nav.conf`、`sandbox-test.sh` 与文档。

当时的候选（保留作记录）：A 只用 80；B 临时重启 Tailscale 续一次；C 自签证书（可含 IP SAN）；D 真实域名 + 自动证书。

**截止日期**

已决定（2026-12-17）；执行时间点 2027-03-13 前。

## D. HTTPS 响应头与仓库配置源的 HSTS 差异（已定：配置源不发）

**现象**

生产 HTTPS 响应带 `Strict-Transport-Security`，而仓库里的 `deploy/nginx/intranet-nav.conf` 不发送 HSTS。

**证据 / 位置**

- S7 只读核对的生产响应头（HTTPS 端口）。
- 配置源 `deploy/nginx/intranet-nav.conf` 的 server 级 `add_header`：注释明确当前不发 HSTS。

**风险**

HSTS 会让浏览器把同一主机的 HTTP 请求升级到 443；本部署没有 443 监听，命中 HSTS 的浏览器可能打不开 `http://<host>/`。用 IP 或域名访问都受影响，取决于浏览器缓存。

**当前决定**

定案：配置源保持不发 HSTS。本部署没有 443 监听，HSTS 会把浏览器升级到打不开的 443（按 IP 访问时浏览器按 RFC 6797 忽略 HSTS，但域名访问会受影响）。将来新增 443 server 块时，在同一改动里发送 HSTS。现网头不主动删，也不用它做任何判断。

**复查条件**

新增 443 监听时一并发送 HSTS。

## E. `/tool-skeleton/` 在生产是 404（已解决）

**现象**

构建产物包含 `tool-skeleton/index.html`，但 nginx 只把 `/` 与 `/_astro/` 路由到新侧，所以 `/tool-skeleton/` 返回 404。

**证据 / 位置**

- `deploy/nginx/intranet-nav.conf` 的 `location = /` 与 `location ^~ /_astro/`。
- `dist/tool-skeleton/index.html`。

**当前决定**

2026-12-17 用户决定从构建中删掉：模板移到 `src/templates/tool-skeleton.astro`（不是页面，不参与构建），文档引用同步更新。不再需要为它加 nginx location。

**复查条件**

无。

## F. 数据接口改为逐文件白名单（已解决）

**现象**

四个 `/…/data/` alias 原先是外层 `allow all`，只靠内嵌 deny 正则拦截；`/home/<user>/concert-tracker/` 目录权限原为 751。

**证据 / 位置**

- 原 `deploy/nginx/intranet-nav.conf`：每个 data location 先 `allow all;` 再 `location ~ (…) { deny all; }`。
- 2026-12-17：`/home/<user>/concert-tracker/` 从 `751 ubuntu:ubuntu` 改为 `750 ubuntu:www-data`；nginx 以 www-data 组身份仍可穿越，`/concert-tracker/data/status.json` 在 80/8443 均实测 200。

**当前决定**

- 目录权限：已收紧到 750（属组 www-data），其他本机用户不能再穿越。
- 数据接口：改成逐文件白名单，只放行 `status.json`、`history.json`、`artists.json`、`usage.json`、`data.json` 这些已知公开文件；其余路径由 `deny all;` 兜底。sandbox 第 18 节改为从真实配置提取白名单并断言，全部通过（123 项断言）。生产 nginx 已部署并逐项 curl 验证：白名单 200，`config.json` / `.py` / `.sh` / `key` / `README.md` 等 403。

**复查条件**

新增工具数据接口时，必须同时更新白名单与 sandbox 断言。
