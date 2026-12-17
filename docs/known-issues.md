# 已知问题与保留例外

> 记录已评估、暂不修复或尚待决定的问题。每条写清现象、证据、当前决定，以及复查条件或截止日期。

## A. 依赖告警：4 个 moderate（保留例外）

**现象**

`npm audit` 报 4 个 moderate，实际是同一条依赖链：`astro@7.5.2 → svgo@4.1.0 → css-select / css-what`。

**证据 / 版本**（2026-12-17 本机实跑）

- `npm audit`：4 moderate。全部来自 `css-what` 的公告（GHSA-4x64-245j-54h4、GHSA-2xp8-p559-r942、GHSA-9j36-46c5-8qff），经 `css-select → svgo → astro` 汇总为一条链。
- `npm ls css-what css-select svgo`：`astro@7.5.2 → svgo@4.1.0 → css-select@6.0.0 → css-what@7.0.0`（`css-what` 去重后只有一份）。
- npm 给出的“修复”是 `npm audit fix --force`，会把 `astro` 从 7.5.2 降到 5.15.9（跨大版本降级）。

**当前决定**

不修。`svgo` 只在构建时处理本仓库自己的 SVG，不处理访客输入，实际风险低；跨大版本降级 `astro` 会破坏项目。

**复查条件**

- `astro` 或 `svgo` 升级时重跑 `npm audit`。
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

## C. HTTPS 8443 证书续期方案待定

**现象**

HTTPS 8443 证书 CN=`<server-hostname>`（Let's Encrypt），到期 2027-03-13。原本靠 `tailscale cert` 续期，但 Tailscale 已在内网改造中停用（现走 EasyTier，`<server-ip>`），且该域名当前不可解析。

**证据 / 版本**

- 证书：`/etc/ssl/<server-hostname>.{crt,key}`，到期 2027-03-13；nginx 在 8443 引用（`deploy/nginx/intranet-nav.conf`）。
- gz 上 `tailscaled` 未运行；`<server-hostname>` 当前不可解析（见 `deploy/DEPLOY.md` 第 6 节）。
- 详细流程与状态注记见 [`deploy/证书续期.md`](../deploy/证书续期.md)。

**当前决定**

尚未选定续期方案。候选：

- A：到期后只用 80 HTTP；
- B：临时重启 Tailscale 续一次；
- C：自签证书（可含 IP SAN，长期有效）；
- D：真实域名 + 自动证书。

倾向 C，但取决于 8443 是否还有实际使用。

**截止日期**

最迟 2027-02 决定。

## D. HTTPS 响应头与仓库配置源的 HSTS 差异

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

## E. `/tool-skeleton/` 在生产是 404

**现象**

构建产物包含 `tool-skeleton/index.html`，但 nginx 只把 `/` 与 `/_astro/` 路由到新侧，所以 `/tool-skeleton/` 返回 404。

**证据 / 位置**

- `deploy/nginx/intranet-nav.conf` 的 `location = /` 与 `location ^~ /_astro/`。
- `dist/tool-skeleton/index.html`。

**当前决定**

不改配置。它是骨架示例页，不是工具入口；要提供它需要新增 location，属单独的配置变更与测试。

**复查条件**

下次改 nginx，或决定删除该页时。

## F. 数据 alias 外层 `allow all` 与旧工具目录权限（残留风险）

**现象**

四个 `/…/data/` alias 的外层是 `allow all`，只靠内嵌 deny 正则拦截；`/home/<user>/concert-tracker/` 目录权限为 751。

**证据 / 位置**

- `deploy/nginx/intranet-nav.conf`：每个 data location 先 `allow all;` 再 `location ~ (…) { deny all; }`。
- 2026-12-17 记录：concert-tracker 目录 751。

**当前决定**

本次不改。deny 名单已由 sandbox 第 18 节从真实配置提取并逐项断言；改成逐文件 allowlist 属于单独的生产配置变更，需重新验收。目录 751 只影响服务器上其他本机用户读取（现只有 ubuntu），下次动服务器时收紧到 750。

**复查条件**

下次改 nginx 或服务器权限时一并处理。
