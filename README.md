# Intranet Nav
# 内网导航基座

A static, strict-CSP intranet portal for six self-hosted tools, built with Astro and served by nginx.
用 Astro 构建、nginx 直出的六工具内网导航基座：严格 CSP、纯静态、零客户端运行时。

![Desktop entry page with six tool cards / 桌面宽度下的入口页，六张工具卡](docs/screenshots/entry-desktop.png)

---

## What this is / 这是什么

**English.** This repository is the shared front end of my personal intranet site: one entry page that links to six self-hosted tools, plus the layout, components, design tokens and deploy scripts those pages share. It exists because the old site was hand-written HTML with a single global stylesheet, and every new tool copied the same header and footer. The base now owns that shell, so adding a tool is one metadata entry.

The six tools still live on the legacy side of the same nginx server (`/var/www/html`). This repository only owns the entry page (`/var/www/base`) and the shared layer, so a redesign here cannot touch a tool's business logic.

**中文。** 本仓库是我个人内网站的共享前端：一个链接到六个自托管工具的入口页，加上这些页面共用的布局、组件、设计令牌与部署脚本。它存在的理由是旧站是手写 HTML + 一份全局样式表，每加一个工具就复制一遍页头页脚。现在基座负责这层外壳，接入一个工具只需一条元数据。

六个工具仍在同一台 nginx 服务器的旧侧（`/var/www/html`）。本仓库只负责新侧入口页（`/var/www/base`）与共享层，所以这里改版不会碰到工具的业务逻辑。

---

## Features / 特性

- **Static by design / 纯静态**：Astro 7.5.2 static MPA; production is nginx serving files, with no Node or SSR process. Node is only needed for development and build. Astro 7.5.2 静态多页；生产由 nginx 直出文件，无常驻 Node / SSR；Node 只用于开发与构建。
- **Strict CSP / 严格 CSP**：the base paths send `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'`; only three documented legacy paths get `style-src 'unsafe-inline'`. 基座路径发送严格策略；只有三条有记录的旧路径放宽 `style-src`。
- **Two-root deployment / 两侧部署**：new entry page in `/var/www/base`, legacy tools in `/var/www/html`, one nginx server. 新侧入口页在 `/var/www/base`，旧工具在 `/var/www/html`，同一个 nginx server。
- **Safe deploys / 安全部署**：path guards, backups, `nginx -t` gate, automatic rollback, and a sandbox suite covering guards, rollback, locking and failure injection. 路径护栏、备份、`nginx -t` 门禁、失败自动回滚，沙箱测试覆盖护栏、回滚、锁与故障注入。
- **Build gate / 构建门禁**：`npm run check:dist` rejects inline `<style>` / bare `<script>` / `on*=` / `style=` / `javascript:` and external URLs in the output. 检查产物中的内联与外链。
- **Accessible and small / 可访问且轻量**：375 px layout without horizontal scroll, keyboard focus rings, Lighthouse accessibility 100; the entry page is about 2.3 KB gzipped. 375px 无横向滚动、键盘焦点环、Lighthouse 可访问性 100；入口页 gzip 约 2.3 KB。
- **One data source / 单一数据源**：tool cards come only from `src/data/tools.ts`. 工具卡只来自 `src/data/tools.ts`。

---

## Quick start / 快速开始

**Requirements / 环境要求**

- Node **≥ 22.23.4** (`package.json` `engines`; verified with 24.24.0) / Node **≥ 22.23.4**（`package.json` 的 `engines`；本机用 24.24.0 验证）
- npm is the canonical package manager (the repo commits `package-lock.json`; pnpm/yarn are not supported) / npm 是唯一支持的包管理器（仓库提交 `package-lock.json`；不支持 pnpm/yarn）

**Install and run / 安装与运行**

```bash
npm ci
npm run dev -- --port 4321 --host 127.0.0.1
# open http://127.0.0.1:4321/
```

**Build and test / 构建与测试**

```bash
npm run build       # astro build → dist/
npm run check:dist  # build-output gate
npm test            # unit tests for the gate itself
```

**Preview the build / 预览构建产物**

```bash
npm run preview -- --port 4322 --host 127.0.0.1
# open http://127.0.0.1:4322/
```

These commands were run on 2026-12-16 (macOS, Node 24.24.0); `npm test` is 22/22 and `check:dist` reports 3 files (2 HTML, 1 CSS).
以上命令已于 2026-12-16 在本机（macOS，Node 24.24.0）实际运行；`npm test` 22/22，`check:dist` 报告 3 个文件（2 HTML、1 CSS）。

---

## Access addresses / 访问地址

| Service | URL | Notes |
| --- | --- | --- |
| HTTP | `http://10.144.144.254/`（80） | Primary address. Port 80 serves the site directly and does **not** redirect to HTTPS. 主地址；80 直接提供站点，**不跳转** HTTPS。 |
| HTTPS | `https://10.144.144.254:8443/` | Port 8443; there is **no listener on 443**. The certificate is issued for the host name only (no IP SAN), so a browser will warn about a name mismatch on the IP address; `curl -k` is used in the runbooks. 8443；**没有** 443。证书只签了域名（无 IP SAN），用 IP 打开浏览器会提示名称不匹配；手册里的 curl 用 `-k`。 |
| HTTPS (host name) | `https://gz-server.tail91d850.ts.net:8443/` | Same certificate. Use only if the name resolves on your device; on 2026-12-16 it did not resolve from the dev machine. 同一证书；域名能解析时可用，2026-12-16 本机实测不能解析。 |

> [!NOTE]
> Neither address is reachable from the public internet; nginx only listens on intranet addresses. The intranet link is EasyTier (`gz` = `10.144.144.254`). Tailscale is no longer running on gz, so old `100.121.159.73` addresses in historical documents do not work.
> 两个地址都不能从公网访问；nginx 只监听内网地址。内网通道是 EasyTier（`gz` = `10.144.144.254`）。gz 上 Tailscale 已不运行，历史文档里的 `100.121.159.73` 地址不可用。

---

## Configuration / 配置

- **Tool cards / 工具卡**：edit `src/data/tools.ts` only. Rules: `docs/standards/base/tool-metadata.md`. 只改这个文件；规则见标准文档。
- **Astro build / 构建**：`astro.config.mjs` sets `output: 'static'`, `inlineStylesheets: 'never'`, `assetsInlineLimit: 0`, `assetsDir: '_astro'`.
- **Secrets / 密钥**：none for this base. `.env.example` documents that there are no environment-variable secrets; nginx only references certificate paths. 基座没有密钥；`.env.example` 说明无环境变量密钥，nginx 只引用证书路径。
- **nginx**：`deploy/nginx/intranet-nav.conf` is the site config source. Deploy overrides (`DIST_DIR`, `BASE_ROOT`, `BACKUP_ROOT`, `LEGACY_ROOT`, `NGINX_BIN`) are listed in `deploy/DEPLOY.md` §7.4.

---

## Deployment / 部署

Topology / 拓扑：

| Side | Root | Serves |
| --- | --- | --- |
| New / 新侧 | `/var/www/base` | entry-page build output; only `location = /` and `location ^~ /_astro/` |
| Legacy / 旧侧 | `/var/www/html` | six tools, `assets/css/base.css`, `/birthday/` proxy, four data aliases; deploy and rollback never write here |

Prerequisites / 前置：SSH access to `gz`, sudo, the deploy scripts in `/home/ubuntu/intranet-nav-deploy-scripts/`, and a built `dist/`. Setup details are in `deploy/DEPLOY.md` §7. / 能 SSH 到 `gz`、有 sudo、gz 上有 `/home/ubuntu/intranet-nav-deploy-scripts/` 的部署脚本，以及已构建的 `dist/`；细节见 `deploy/DEPLOY.md` §7。

Build on the dev machine, copy the output to a non-site directory on gz, then deploy:

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ gz:/home/ubuntu/intranet-nav-dist/
ssh gz 'sudo env DIST_DIR=/home/ubuntu/intranet-nav-dist /home/ubuntu/intranet-nav-deploy-scripts/deploy.sh'
```

Roll back to the latest backup / 回滚到最近一次备份：

```bash
ssh gz 'sudo /home/ubuntu/intranet-nav-deploy-scripts/rollback.sh'
```

> [!IMPORTANT]
> Deploy the new side **before** installing or switching nginx configuration. The new `location = /` reads `/var/www/base/index.html`; the reverse order makes `/` return 404.
> **先部署新侧，再切换 nginx 配置。** 新配置的 `location = /` 直接读 `/var/www/base/index.html`；反序会让 `/` 404。

Full runbook (backups, nginx install, rollback, restore) / 完整手册（备份、nginx 安装、回滚、恢复）：`deploy/DEPLOY.md`。CSP rehearsal and config rollback / CSP 预演与配置回滚：`deploy/nginx/csp-report-only.md`。

---

## Adding a tool / 接入新工具

If the tool page already exists, add one `Tool` to `src/data/tools.ts`. If it does not, copy `src/pages/tool-skeleton.astro`, create the page, then register it. Step-by-step guide: `docs/how-to-add-a-tool.md`.
工具页已存在时，只在 `src/data/tools.ts` 加一条 `Tool`；还没有页面时，从 `src/pages/tool-skeleton.astro` 复制新建，再登记。分步指南见 `docs/how-to-add-a-tool.md`。

---

## FAQ / 常见问题

**Does HTTP redirect to HTTPS? / HTTP 会跳 HTTPS 吗？**
No. Port 80 serves the site directly; HTTPS is on 8443, not 443. This is the current, documented state.
不会。80 直接提供站点；HTTPS 在 8443 而不是 443。这是已记录的现状。

**Why 8443? / 为什么是 8443？**
That is the port nginx listens on for TLS in this deployment. Nothing listens on 443.
这是本部署中 nginx 的 TLS 监听端口；443 没有监听。

**Where is the entry page? / 入口页在哪？**
`/var/www/base` on gz, served by `location = /` and `location ^~ /_astro/`.
在 gz 的 `/var/www/base`，由这两个 location 提供。

**Where are the six tools? / 六个工具在哪？**
`/var/www/html` on gz (legacy side), unchanged by this repository's deploy.
在 gz 的 `/var/www/html`（旧侧），本仓库的部署不改动它。

**Where are backups? / 备份在哪？**
`/var/backups/intranet-nav-base/` (new side) and `/etc/nginx/backups/` (nginx config).
新侧在 `/var/backups/intranet-nav-base/`，nginx 配置在 `/etc/nginx/backups/`。

**`/` is 404 after a config switch. What now? / 切配置后 `/` 404 怎么办？**
Deploy the new side immediately (`deploy.sh`), or roll the nginx config back (`deploy/nginx/csp-report-only.md` §4).
立即补部署新侧（`deploy.sh`），或按 `deploy/nginx/csp-report-only.md` §4 回滚配置。

**Something looks broken. Where do I look? / 出问题看哪里？**
`sudo nginx -t`, `systemctl is-active nginx`, the nginx error log, and the deploy/rollback output.
`sudo nginx -t`、`systemctl is-active nginx`、nginx 错误日志，以及部署/回滚脚本输出。

---

## Project docs / 项目文档

- [`deploy/DEPLOY.md`](deploy/DEPLOY.md) — deployment, backup, rollback and restore runbook.
- [`deploy/nginx/csp-report-only.md`](deploy/nginx/csp-report-only.md) — CSP rehearsal, nginx switch and config rollback.
- [`docs/how-to-add-a-tool.md`](docs/how-to-add-a-tool.md) — add a tool in 5 minutes.
- [`docs/data-model.md`](docs/data-model.md) — `Tool` model and read-only data endpoints.
- [`docs/README.md`](docs/README.md) — documentation index (Diátaxis).
- [`docs/adr/`](docs/adr/) — architecture decision records.
- [`docs/standards/base/tool-metadata.md`](docs/standards/base/tool-metadata.md) — tool-card metadata standard.
- [`docs/visual-verification.md`](docs/visual-verification.md) and [`docs/screenshots/`](docs/screenshots/) — visual and accessibility evidence.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`LICENSE`](LICENSE)

---

## License / 许可证

MIT, see [`LICENSE`](LICENSE). Third-party components keep their own licenses (Astro is MIT).
MIT，见 [`LICENSE`](LICENSE)。第三方组件沿用各自许可证（Astro 为 MIT）。
