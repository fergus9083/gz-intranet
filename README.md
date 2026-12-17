# Intranet Nav（内网导航基座）

One entry page for all your self-hosted tools: static Astro front end, shared layout and design tokens, nginx deploy and rollback scripts you can undo.
给所有自托管工具一个入口页：Astro 静态前端、共享布局与设计令牌，以及可回滚的 nginx 部署脚本。

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node ≥ 22.23.4](https://img.shields.io/badge/node-%E2%89%A5%2022.23.4-green)

![Desktop entry page with six tool cards / 桌面宽度下的入口页，六张工具卡](docs/screenshots/entry-desktop.png)

**Who it's for / 适合谁**：you run several internal tools behind nginx and want one home page, one shared shell, and deploys with a rollback button. 适合在 nginx 后面跑着多个内部工具、想要统一入口、共享外壳和可回滚部署的人。

---

## Why this exists / 为什么做它

**English.** The old home page was one hand-written HTML file with a single global stylesheet; every new tool copied the same header and footer. This base owns that shell now: adding a tool is one metadata entry, and the entry page, shared components and deploy scripts live in one place. Each tool keeps its own code and is deployed separately, so a redesign here cannot touch a tool's business logic.

**中文。** 以前的入口页是一个手写 HTML 加一份全局样式表，每加一个工具就复制一遍页头页脚。现在这层外壳由基座统一负责：新增工具只需一条元数据，入口页、共享组件与部署脚本都在一处。每个工具各自独立部署，这里改版不会碰到它们的业务逻辑。

---

## What you get / 能做什么

- **A fast entry page / 一个快的入口页**：static HTML served by nginx, no Node process in production; the entry page is about 2.3 KB gzipped. 静态页面由 nginx 直出，生产无常驻 Node；入口页 gzip 约 2.3 KB。
- **A strict security baseline / 严格的安全基线**：strict CSP on the base paths (`default-src 'self'`; no inline scripts or styles), and a build gate (`npm run check:dist`) that rejects inline `<style>`, bare `<script>`, `on*=`, `style=`, `javascript:` and external URLs in the output. 基座路径严格 CSP，构建门禁拒绝内联与外链。
- **Deploys you can undo / 可回滚的部署**：path guards, backups, an `nginx -t` gate, automatic rollback on failure, and a sandbox suite that injects failures to prove each of them. 路径护栏、备份、`nginx -t` 门禁、失败自动回滚，沙箱套件用故障注入逐项验证。
- **A layout you can extend / 可扩展的布局**：shared layout, components and design tokens; the tool grid reads a single data source (`src/data/tools.ts`). 共享布局、组件与设计令牌；工具卡只来自一个数据源。
- **Phone and keyboard friendly / 手机与键盘友好**：375 px layout without horizontal scroll, visible focus rings, Lighthouse accessibility 100. 375px 无横向滚动、焦点环可见、Lighthouse 可访问性 100。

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

## Configuration / 配置

- **Tool cards / 工具卡**：edit `src/data/tools.ts` only. Rules: `docs/standards/base/tool-metadata.md`. 只改这个文件；规则见标准文档。
- **Astro build / 构建**：`astro.config.mjs` sets `output: 'static'`, `inlineStylesheets: 'never'`, `assetsInlineLimit: 0`, `assetsDir: '_astro'`.
- **Secrets / 密钥**：none for this base. `.env.example` documents that there are no environment-variable secrets; nginx only references certificate paths. 基座没有密钥；`.env.example` 说明无环境变量密钥，nginx 只引用证书路径。
- **nginx**：`deploy/nginx/intranet-nav.conf` is the site config source. Deploy overrides (`DIST_DIR`, `BASE_ROOT`, `BACKUP_ROOT`, `LEGACY_ROOT`, `NGINX_BIN`) are listed in `deploy/DEPLOY.md` §7.4.

---

## Deployment / 部署

The shape of a deployment; replace `<...>` with your own values.

部署形态如下；把 `<...>` 换成你自己的值。

| Side | Root | Serves |
| --- | --- | --- |
| New / 新侧 | `<site-root>` | entry-page build output; only `location = /` and `location ^~ /_astro/` |
| Legacy / 旧侧 | `<legacy-root>` | the tools you already run; deploy and rollback never write here |

Prerequisites / 前置：SSH access to `<host>`, sudo, the deploy scripts on the server, and a built `dist/`. Setup details are in `deploy/DEPLOY.md` §7. / 能 SSH 到 `<host>`、有 sudo、服务器上有部署脚本，以及已构建的 `dist/`；细节见 `deploy/DEPLOY.md` §7。

Build on the dev machine, copy the output to a non-site directory on the server, then deploy:

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ <host>:<deploy-dir>/dist/
ssh <host> 'sudo env DIST_DIR=<deploy-dir>/dist <deploy-dir>/deploy.sh'
```

Roll back to the latest backup / 回滚到最近一次备份：

```bash
ssh <host> 'sudo <deploy-dir>/rollback.sh'
```

> [!IMPORTANT]
> Deploy the new side **before** installing or switching nginx configuration. The new `location = /` reads `<site-root>/index.html`; the reverse order makes `/` return 404.
> **先部署新侧，再切换 nginx 配置。** 新配置的 `location = /` 直接读 `<site-root>/index.html`；反序会让 `/` 404。

Full runbook (backups, nginx install, rollback, restore) / 完整手册（备份、nginx 安装、回滚、恢复）：`deploy/DEPLOY.md`。CSP rehearsal and config rollback / CSP 预演与配置回滚：`deploy/nginx/csp-report-only.md`。

---

## Adding a tool / 接入新工具

If the tool page already exists, add one `Tool` to `src/data/tools.ts`. If it does not, copy `src/pages/tool-skeleton.astro`, create the page, then register it. Step-by-step guide: `docs/how-to-add-a-tool.md`.
工具页已存在时，只在 `src/data/tools.ts` 加一条 `Tool`；还没有页面时，从 `src/pages/tool-skeleton.astro` 复制新建，再登记。分步指南见 `docs/how-to-add-a-tool.md`。

---

## FAQ / 常见问题

**Does HTTP redirect to HTTPS? / HTTP 会跳 HTTPS 吗？**
No. Plain HTTP serves the site directly; HTTPS is on a separate port (8443 in the reference deployment). This is the current, documented state.
不会。HTTP 直接提供站点；HTTPS 在另一个端口（参考部署里是 8443）。这是当前已记录的现状。

**Where is the entry page deployed? / 入口页部署在哪？**
At `<site-root>`, served by `location = /` and `location ^~ /_astro/`.
在 `<site-root>`，由这两个 location 提供。

**Where are the tools? / 工具在哪？**
`<legacy-root>`, unchanged by this repository's deploy.
在 `<legacy-root>`，本仓库的部署不改动它。

**Where are backups? / 备份在哪？**
Configured by `BACKUP_ROOT` (deploy overrides, `deploy/DEPLOY.md` §7.4).
由 `BACKUP_ROOT` 决定（部署覆盖项，见 `deploy/DEPLOY.md` §7.4）。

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
