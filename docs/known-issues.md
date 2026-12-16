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

HTTPS 8443 证书 CN=`gz-server.tail91d850.ts.net`（Let's Encrypt），到期 2027-03-13。原本靠 `tailscale cert` 续期，但 Tailscale 已在内网改造中停用（现走 EasyTier，`10.144.144.254`），且该域名当前不可解析。

**证据 / 版本**

- 证书：`/etc/ssl/gz-server.tail91d850.ts.net.{crt,key}`，到期 2027-03-13；nginx 在 8443 引用（`deploy/nginx/intranet-nav.conf`）。
- gz 上 `tailscaled` 未运行；`gz-server.tail91d850.ts.net` 当前不可解析（见 `deploy/DEPLOY.md` 第 6 节）。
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
