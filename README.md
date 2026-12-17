# Intranet Nav / 内网导航

One home page for all your self-hosted tools, with a shell you can extend and deploys you can undo.
给所有自托管工具一个入口页：外壳可扩展，部署可回滚。

Static Astro front end, shared layout and design tokens, nginx deploy/rollback scripts.
底层是 Astro 静态前端、共享布局与设计令牌，以及 nginx 部署/回滚脚本。

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node ≥ 22.23.4](https://img.shields.io/badge/node-%E2%89%A5%2022.23.4-green)

![Desktop entry page: six instrument-panel tool cards on a near-black dot grid / 桌面入口页：近黑点阵网格上的六张仪器面板工具卡](docs/screenshots/entry-1440.png)

**Who it's for / 适合谁**：you run several internal tools behind nginx and want one home page, one shared shell, and deploys with a rollback button. 适合在 nginx 后面跑着多个内部工具、想要统一入口、共享外壳和可回滚部署的人。

---

## Why this exists / 为什么做它

**English.** The old home page was one hand-written HTML file with a single global stylesheet; every new tool copied the same header and footer. This base owns that shell now: adding a tool is one metadata entry, and the entry page, shared components and deploy scripts live in one place. Each tool keeps its own code and is deployed separately, so a redesign here cannot touch a tool's business logic.

**中文。** 以前的入口页是一个手写 HTML 加一份全局样式表，每加一个工具就复制一遍页头页脚。现在这层外壳由基座统一负责：新增工具只需一条元数据，入口页、共享组件与部署脚本都在一处。每个工具各自独立部署，这里改版不会碰到它们的业务逻辑。

---

## What you get / 能做什么

- **One home page that stays fast / 一个快的入口页**：static HTML from nginx, no Node process in production. The entry HTML is **1.2 KB gzipped**; HTML + CSS + JS together are **4.0 KB gzipped**. nginx 直出静态 HTML，生产无常驻 Node；入口 HTML gzip 1.2 KB，核心资源合计 4.0 KB。
- **One shell for every tool / 一套外壳**：adding a tool is one entry in `src/data/tools.ts`; the entry page, shared components and deploy scripts live in one place. 新增工具只加一条元数据，入口页、共享组件与部署脚本都在一处。
- **Strict by default / 默认严格**：strict CSP on the base paths, and a build gate (`npm run check:dist`) that rejects inline styles or scripts, `on*=`, `style=`, `javascript:` and external URLs before they ship. 基座路径严格 CSP，构建门禁在发布前拒绝内联、事件属性与外链。
- **Pointer effects that know when to stop / 会停的指针特效**：four decorative layers on a desktop fine pointer (grid reveal, spotlight, crosshair, X/Y readout); touch and reduced-motion get the static grid. The script is **854 B gzipped** and makes no network request, writes no storage and reads no cookie. 桌面精细指针下四层装饰；触屏与减少动效只留静态网格。脚本 gzip 854 B，不联网、不写存储、不读 cookie。
- **Deploys with an undo button / 可回滚部署**：path guards, backups, an `nginx -t` gate, automatic rollback on failure, and a sandbox suite that injects failures to prove each guard. 路径护栏、备份、nginx 门禁、失败自动回滚，沙箱用故障注入逐项验证。
- **Works on a phone and a keyboard / 手机与键盘可用**：375 px single column, no horizontal scroll, ≥ 44 px card targets, visible focus rings, Lighthouse mobile **100 performance / 100 accessibility**. 375px 单列、无横向滚动、触控目标 ≥44px、焦点环可见，Lighthouse 移动端 100/100。

---

## Visual design and pointer effects / 视觉与指针特效

**English.** The entry page uses a precision-raster look: a near-black dot grid, hard-edged instrument-panel cards, monospace labels and one lime accent. On a desktop with a fine pointer, the cursor lights up the grid, adds a 420 px spotlight, draws a crosshair and prints an X/Y readout. The overlay is decorative (`aria-hidden`, `pointer-events: none`); every tool stays reachable without it.

**中文。** 入口页是「精密光栅」：近黑点阵网格、硬边仪器面板卡、等宽标签，只有一种柠檬绿强调色。桌面精细指针下，光标点亮网格，带 420px 聚光、十字准星与 X/Y 坐标读数。特效层只是装饰（`aria-hidden`、不接收指针事件），没有它也不影响任何工具入口。

![Pointer overlay active at (900, 380): grid reveal, spotlight, crosshair and readout / 指针特效开启：网格显影、聚光、准星与读数](docs/screenshots/entry-1440-pointer.png)

| Tier / 档位 | Condition / 条件 | What renders / 渲染内容 |
| --- | --- | --- |
| `full` | `(hover: hover) and (pointer: fine)`, no reduced-motion | grid reveal, spotlight, crosshair, X/Y readout |
| `touch` | coarse pointer or `(hover: none)` | static dot grid only |
| `reduced` | `prefers-reduced-motion: reduce` (wins over `touch`) | static dot grid only |

Tier rules and implementation constraints: [`docs/standards/base/pointer-effects.md`](docs/standards/base/pointer-effects.md). 档位规则与实现约束见该标准。
Screenshots are real renders of the built page from the local preview (no real tool data); 截图为构建产物的真实渲染，来自本地预览（无真实工具数据）：

| File | Shows / 说明 |
| --- | --- |
| [`entry-1440.png`](docs/screenshots/entry-1440.png) | Desktop static, three columns / 桌面静态三列 |
| [`entry-1440-pointer.png`](docs/screenshots/entry-1440-pointer.png) | Desktop, pointer at (900, 380): all four layers / 桌面指针四层齐开 |
| [`entry-375-full.png`](docs/screenshots/entry-375-full.png) | 375 px **full-page capture** (not the `full` pointer tier; at 375 px the tier is `touch`) / 375px 全页截图（不是 `full` 档；375px 下是 `touch` 档） |
| [`entry-1440-reduced.png`](docs/screenshots/entry-1440-reduced.png) | Reduced motion: same pixels as static / 减少动效：与静态图逐像素相同 |
| [`entry-375-touch.png`](docs/screenshots/entry-375-touch.png) | Touch emulation: same pixels as static / 触屏模拟：与静态图逐像素相同 |

---

## Accessibility / 可访问性

- **Keyboard / 键盘**：Tab reaches the six cards in data order; `:focus-visible` draws a 2 px lime ring with 3 px offset; there is no `outline: none` anywhere. Tab 依次到达六张卡，焦点环 2px 柠檬绿、偏移 3px，全局没有 `outline: none`。
- **Contrast / 对比度**：body text **18.50:1**, muted text **5.96:1** on the background and **5.79:1** on panels (WCAG AA; the 7:1 target is not met), accent **17.72:1**. The focus ring is non-text, 17.72:1 (needs ≥ 3:1). 正文 18.50:1，muted 5.96 / 5.79:1（过 AA，未达 7:1 目标），强调色 17.72:1。
- **Motion / 动效**：`prefers-reduced-motion: reduce` removes every pointer layer and card transition. 减少动效时关闭全部指针特效层与卡片过渡。
- **Touch / 触屏**：375 px single column, no horizontal scroll, ≥ 44 px card targets, no sticky hover. 375px 单列、无横向滚动、触控目标 ≥44px、无粘滞 hover。
- **Audit / 审计**：Lighthouse 13.8.0 mobile: Performance **100**, Accessibility **100**; raw JSON in [`docs/screenshots/entry-lighthouse-mobile.json`](docs/screenshots/entry-lighthouse-mobile.json). Manual evidence and numbers: [`docs/visual-verification.md`](docs/visual-verification.md).

---

## Quick start / 快速开始

**Requirements / 环境要求**

- Node **≥ 22.23.4** (`package.json` `engines`; tested with 24.24.0, use a current LTS) / Node **≥ 22.23.4**（`package.json` 的 `engines`；以 24.24.0 验证，建议用当前 LTS）
- npm is the canonical package manager (the repo commits `package-lock.json`; pnpm/yarn are not supported) / npm 是唯一支持的包管理器（仓库提交 `package-lock.json`；不支持 pnpm/yarn）

**Install and run / 安装与运行**

```bash
npm ci
npm run dev -- --port 4321 --host 127.0.0.1
# open http://127.0.0.1:4321/  (if 4321 is busy, pass another --port)
```

**Build and test / 构建与测试**

```bash
npm run build       # astro build → dist/
npm run check:dist  # build-output gate
npm test            # unit tests for the gate and pointer tiers
```

**Preview the build / 预览构建产物**

```bash
npm run preview -- --port 4322 --host 127.0.0.1
# open http://127.0.0.1:4322/
```

These commands were last verified on **2026-12-17** (macOS, Node 24.24.0): `npm test` is **42/42** and `check:dist` reports **3 files (1 HTML, 1 CSS, 1 JS)**.
以上命令最近于 **2026-12-17** 在本机实际运行（macOS，Node 24.24.0）：`npm test` **42/42**，`check:dist` 报告 **3 个文件（1 HTML、1 CSS、1 JS）**。

---

## Configuration / 配置

- **Tool cards / 工具卡**：edit `src/data/tools.ts` only. Rules: `docs/standards/base/tool-metadata.md`. 只改这个文件；规则见标准文档。
- **Pointer effects / 指针特效**：tier rules and the per-tier feature table live in `src/scripts/pointer-mode.js` (`PROFILE_FEATURES`); the contract is `docs/standards/base/pointer-effects.md`. 档位判定与各档特性表在 `src/scripts/pointer-mode.js`，约定见标准文档。
- **Astro build / 构建**：`astro.config.mjs` sets `output: 'static'`, `inlineStylesheets: 'never'`, `assetsInlineLimit: 0`, `assetsDir: '_astro'`.
- **Secrets / 密钥**：none for this base. `.env.example` documents that there are no environment-variable secrets; nginx only references certificate paths. 基座没有密钥；`.env.example` 说明无环境变量密钥，nginx 只引用证书路径。
- **nginx**：`deploy/nginx/intranet-nav.conf` is the site config source. Deploy overrides (`DIST_DIR`, `BASE_ROOT`, `BACKUP_ROOT`, `LEGACY_ROOT`, `NGINX_BIN`) are listed in `deploy/DEPLOY.md` §7.4.

---

## Deployment / 部署

The shape of a deployment; replace `<...>` with your own values (including the angle brackets, or the shell reads them as redirection).

部署形态如下；把 `<...>` 换成你自己的值（连同尖括号一起替换，否则 shell 会当成重定向）。

| Side / 侧 | Root / 根 | Serves / 提供 |
| --- | --- | --- |
| New / 新侧 | `<site-root>` | entry-page build output; only `location = /` and `location ^~ /_astro/` / 入口页构建产物；只由这两个 location 提供 |
| Legacy / 旧侧 | `<legacy-root>` | the tools you already run; deploy and rollback never write here / 现有工具；部署与回滚从不写入 |

> [!NOTE]
> Only `/` and `/_astro/` are routed to the new side. Any other page you add (for example a new tool page) needs its own nginx `location`, or must be served from the legacy side.
> 新侧只路由 `/` 与 `/_astro/`；新增的其他页面（如工具页）需要自己的 nginx location，或放旧侧。

Prerequisites / 前置：SSH access to `<host>` with sudo, **nginx** (it serves the static build; there is no Node process in production), the deploy scripts on the server, and a built `dist/`. For HTTPS, nginx also needs a certificate and key; this repository only references their paths. / 能 SSH 到 `<host>` 且有 sudo、已装 **nginx**（直出静态产物，生产没有 Node 进程）、服务器上有部署脚本、已构建 `dist/`；HTTPS 还需要证书与私钥，本仓库只引用路径。

Build and gate on the dev machine, copy the build and the scripts to the server, then deploy:

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ <host>:<dist-dir>/
rsync -a deploy/scripts/ <host>:<deploy-dir>/
ssh <host> 'sudo env DIST_DIR=<dist-dir> <deploy-dir>/deploy.sh'
```

The script copy must match the tree you ship; `deploy.sh` refuses unsafe paths, backs up the new side, and rolls back automatically if `nginx -t` or reload fails.
脚本副本必须与上线版本一致；`deploy.sh` 拒绝不安全路径、备份新侧，并在 nginx 校验或 reload 失败时自动回滚。

Roll back to the latest backup / 回滚到最近一次备份：

```bash
ssh <host> 'sudo <deploy-dir>/rollback.sh'
```

> [!IMPORTANT]
> Deploy the new side **before** installing or switching nginx configuration. The new `location = /` reads `<site-root>/index.html`; the reverse order makes `/` return 404.
> **先部署新侧，再切换 nginx 配置。** 新配置的 `location = /` 直接读 `<site-root>/index.html`；反序会让 `/` 404。

Runbook for the entry page (deploy, observation window, rollback, troubleshooting) / 入口页运维手册（部署、观察窗、回滚、排障）：[`docs/operations.md`](docs/operations.md)。Script-level detail / 脚本细节：`deploy/DEPLOY.md`。CSP rehearsal and config rollback / CSP 预演与配置回滚：`deploy/nginx/csp-report-only.md`。

---

## Adding a tool / 接入新工具

If the tool page already exists, add one `Tool` to `src/data/tools.ts`. If it does not, copy `src/templates/tool-skeleton.astro`, create the page, then register it and give nginx a way to serve it. Step-by-step guide: `docs/how-to-add-a-tool.md`.
工具页已存在时，只在 `src/data/tools.ts` 加一条 `Tool`；还没有页面时，从 `src/templates/tool-skeleton.astro` 复制新建，再登记并让 nginx 能提供该路径。分步指南见 `docs/how-to-add-a-tool.md`。

---

## FAQ / 常见问题

**Does HTTP redirect to HTTPS? / HTTP 会跳 HTTPS 吗？**
No. Plain HTTP serves the site directly; HTTPS is on a separate port (8443 in the reference deployment). This is the current, documented state.
不会。HTTP 直接提供站点；HTTPS 在另一个端口（参考部署里是 8443）。这是当前已记录的现状。

**`/` is 404 after a config switch. What now? / 切配置后 `/` 404 怎么办？**
Deploy the new side immediately (`deploy.sh`), or roll the nginx config back (`deploy/nginx/csp-report-only.md` §4).
立即补部署新侧（`deploy.sh`），或按 `deploy/nginx/csp-report-only.md` §4 回滚配置。

**Where are backups? / 备份在哪？**
Configured by `BACKUP_ROOT` (deploy overrides, `deploy/DEPLOY.md` §7.4); restore and retention steps are in `docs/operations.md` §5.
由 `BACKUP_ROOT` 决定（部署覆盖项，见 `deploy/DEPLOY.md` §7.4）；恢复与保留见 `docs/operations.md` §5。

**Something looks broken. Where do I look? / 出问题看哪里？**
`sudo nginx -t`, `systemctl is-active nginx`, the nginx error log, and the deploy/rollback output. Entry-page checklist: `docs/operations.md` §6.
`sudo nginx -t`、`systemctl is-active nginx`、nginx 错误日志，以及部署/回滚脚本输出；入口页清单见 `docs/operations.md` §6。

---

## Project docs / 项目文档

- [`docs/operations.md`](docs/operations.md) — entry-page runbook: deploy, observe, roll back, troubleshoot / 入口页运维手册：部署、观察、回滚、排障.
- [`deploy/DEPLOY.md`](deploy/DEPLOY.md) — full deployment, backup, rollback and restore runbook / 完整部署、备份、回滚与恢复手册.
- [`deploy/nginx/csp-report-only.md`](deploy/nginx/csp-report-only.md) — CSP rehearsal, nginx switch and config rollback / CSP 预演、nginx 切换与配置回滚.
- [`docs/how-to-add-a-tool.md`](docs/how-to-add-a-tool.md) — add a tool in 5 minutes / 5 分钟接入新工具.
- [`docs/data-model.md`](docs/data-model.md) — `Tool` model and read-only data endpoints / `Tool` 模型与只读数据入口.
- [`docs/README.md`](docs/README.md) — documentation index (Diátaxis) / 文档索引.
- [`docs/adr/`](docs/adr/) — architecture decision records / 架构决策记录.
- [`docs/standards/base/tool-metadata.md`](docs/standards/base/tool-metadata.md) and [`docs/standards/base/pointer-effects.md`](docs/standards/base/pointer-effects.md) — tool-card and pointer-effect standards / 工具卡与指针特效标准.
- [`docs/visual-verification.md`](docs/visual-verification.md) and [`docs/screenshots/`](docs/screenshots/) — visual, accessibility and performance evidence / 视觉、可访问性与性能证据.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`LICENSE`](LICENSE)

---

## License / 许可证

MIT, see [`LICENSE`](LICENSE). Third-party components keep their own licenses (Astro is MIT).
MIT，见 [`LICENSE`](LICENSE)。第三方组件沿用各自许可证（Astro 为 MIT）。
