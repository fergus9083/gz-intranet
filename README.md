![Intranet Nav logo: lime dot on a near-black dot grid / 内网导航标识：近黑点阵网格上的柠檬绿点](docs/logo.svg)

# Intranet Nav / 内网导航

One home page for your self-hosted tools. Generate passwords without your input leaving the browser, follow your concert schedule from local files, and undo a bad deploy with one command.
给自托管工具一个统一入口页。密码生成时输入不离浏览器，演唱会行程只读本地文件，发错了用一条命令回滚。

**Who it's for / 适合谁**：you run several tools behind a web server and want one shared shell, a local-only password generator, a concert tracker that never calls out, and deploys you can undo. 适合跑着多个工具、想要统一外壳、密码不离本、演唱会页不外联、部署可撤销的人。

**What you can do / 能做什么**

- Open one page to reach every tool, with the same shell on all three pages. 打开一个入口页即可到达所有工具，三个页面共用同一外壳。
- Generate a 4–32 character password locally with two verified algorithms; no network request, no storage, no cookie. 用两种已校验算法在本地生成 4–32 位密码；不联网、不写存储、不读 cookie。
- See every city in your show data on a keyboard-scrollable chart; at 375px the chart scrolls inside itself, not the page. 演出数据里的每座城市都能在可键盘滚动的图上看到；375px 下只在图表内滚动，页面不动。
- Undo a bad deploy with one command, backed by an automatic backup and a build gate. 一条命令撤销发错的部署，自动备份与构建门禁兜底。
- Ship a **1,243 B gzipped** entry page with no Node process in production. 入口页 gzip **1,243 B**，生产环境没有 Node 进程。

The three pages are prebuilt HTML served by a web server; there is no database or external service in production.
三个页面都是预构建 HTML，由 web 服务直出；生产环境没有数据库或外部服务。

**Quick start / 快速开始**

```bash
git clone https://github.com/fergus9083/intranet-nav.git
cd intranet-nav
npm ci && npm run build && npm run check:dist && npm test
```

Serve `dist/` from any static web server. Deployment and rollback steps are in [`docs/operations.md`](docs/operations.md). / 把 `dist/` 交给任意静态 web 服务即可；部署与回滚见 `docs/operations.md`。

Screenshots show an example deployment under a neutral demo brand (`Homebase`). This is a starter template: the six tool cards are sample entries; use your own brand and tool data.
截图展示的是采用中性演示品牌（`Homebase`）的示例部署。这是起始模板，六张工具卡是示例条目；换成你自己的品牌与工具数据即可。

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node ≥ 22.23.4](https://img.shields.io/badge/node-%E2%89%A5%2022.23.4-green)

![Desktop entry page: six instrument-panel tool cards on a near-black dot grid / 桌面入口页：近黑点阵网格上的六张仪器面板工具卡](docs/screenshots/entry-1440.png)

![Password generator page: algorithm choice, master input and local generation / 密码生成器子页：算法选择、主记忆串输入与本地生成](docs/screenshots/pg-1440.png)

![Concert tracker page: dual-track timeline, show stats and a countdown under a deep-space glow / 演唱会行程页：双轨时间轴、演出统计与倒计时，深空炽光视觉](docs/screenshots/concert-tracker/ct-1440.png)

---

## Design constraints / 设计约束

**English.** This is the authoritative entry point for the site's design rules. Read it before changing the interface; linked files hold the details.
**中文.** 这是本仓库设计约束的权威入口；改动界面前先读它，细则见链接的标准文件。

1. **Stack / 技术栈**：Astro static MPA with plain CSS/TS; system font stack, no font files; no UI library, Tailwind, Preact, CDN or telemetry. / Astro 静态 MPA + 原生 CSS/TS；系统字体栈、零字体文件；不引入 UI 库、Tailwind、Preact、CDN、遥测。
2. **CSS & CSP / 样式与 CSP**：Same-origin external CSS; zero inline `<style>` / `style=` / `on*=`; strict CSP, no `unsafe-inline` / `unsafe-eval`. `npm run check:dist` gates the build output. / 同源外链 CSS；零内联 `<style>` / `style=` / `on*=`；严格 CSP，不放宽 `unsafe-inline` / `unsafe-eval`；`npm run check:dist` 门禁检查构建产物。
3. **Navigation data / 导航数据**：`src/data/tools.ts` is the single source for tool cards; `href` is a same-origin absolute path and the six entries stay fixed. / `src/data/tools.ts` 是工具卡的唯一数据源，`href` 为同源绝对路径，六个条目保持不变。见 [`docs/standards/base/tool-metadata.md`](docs/standards/base/tool-metadata.md)。
4. **Data handling / 数据处理**：Input is not persisted and makes no outbound request; no secret, token, real hostname or personal path enters the repository. / 输入不持久化、不发外部网络请求；密钥、token、真实主机名、个人路径不入库。
5. **Visual baseline / 视觉基线**：The entry page's Precision Raster is the baseline (near-black dot grid, hard-edged instrument panels, monospace labels, one lime accent). Sub-pages only make **scoped token deltas** — no global `:root` edit, no weaker contrast/CSP/gzip, no new dependency or external asset; color changes need screenshot confirmation. / 入口页「精密光栅」是基线（近黑点阵网格、硬边仪器面板、等宽标签、单一柠檬绿强调）；子页只做**作用域内令牌微差**——不改全局 `:root`、不削弱对比度/CSP/gzip、不新增依赖或外链；改色须截图确认。见 [`docs/standards/base/scoped-token-delta.md`](docs/standards/base/scoped-token-delta.md) 与 [`docs/standards/base/pointer-effects.md`](docs/standards/base/pointer-effects.md)。
6. **Accessibility / 可访问性**：WCAG 2.1 AA; body and muted ≥ 4.5:1, visible focus ring; 375 px single column, no horizontal scroll, ≥ 44 px touch targets; `prefers-reduced-motion` and touch degrade to a static grid. / WCAG 2.1 AA；正文与 muted ≥ 4.5:1，焦点环可见；375px 单列、无横向滚动、触控目标 ≥44px；`prefers-reduced-motion` 与触屏下降级为静态网格。
7. **Performance / 性能**：Core assets gzip ≤ 200 KB; Lighthouse mobile performance ≥ 90. / 核心资源 gzip ≤ 200KB；Lighthouse 移动性能 ≥ 90。
8. **Deployment / 部署**：New and old sides are physically separate; the legacy `assets/css/base.css` and the 1.0 directory stay untouched; a new page needs its own nginx `location` and strict CSP. / 新旧两侧物理分离；旧 `assets/css/base.css` 与旧 1.0 目录不动；新增页面需自己的 nginx `location`，走严格 CSP。见 [`deploy/DEPLOY.md`](deploy/DEPLOY.md)。
9. **Scope / 范围**：`software-tracker` stays as-is — no refactor, no migration. / `software-tracker`（软件追踪）保持现状、不重构、不迁移。

**English.** Rules 2, 3, 4 and 7 are machine-checkable and enforced by `npm run check:dist`, `npm test`, `bash scripts/check-secrets.sh` and CI. A local pre-commit hook runs build, gate, tests and the secret scan (`git config core.hooksPath .githooks`; disable with `git config --unset core.hooksPath`); `CONTRIBUTING.md` repeats the checklist.
**中文.** 第 2、3、4、7 条可机器核查，由 `npm run check:dist`、`npm test`、`bash scripts/check-secrets.sh` 与 CI 强制执行。本地提交前门禁会自动跑构建、门禁、测试与密钥扫描（`git config core.hooksPath .githooks`；关闭用 `git config --unset core.hooksPath`）；`CONTRIBUTING.md` 也列出该清单。

---

## Why this exists / 为什么做它

**English.** Maintaining a hand-written HTML home page means copying the same header and footer for every new tool, with no undo button after a bad publish. Here the shell is one build: add a tool with one metadata entry, ship behind a strict-CSP gate, and roll back a bad deploy with one command. The entry page is **1,243 B gzipped**, all three pages are static, and there is no Node process in production. The table below shows the difference from a hand-written page.

**中文.** 维护手写 HTML 首页时，每加一个工具都要复制页头页脚，发错了也没有撤销按钮。这里把外壳收敛成一次构建：加工具只改一条元数据，发布前有严格 CSP 门禁，部署出错一条命令即可回滚。入口页 gzip **1,243 B**，三个页面都是静态的，生产环境没有 Node 进程。下表是与手写页面的对比。

| Task / 事项 | Hand-written HTML / 手写 HTML | This project / 本项目 |
| --- | --- | --- |
| Add a tool / 加工具 | Copy header and footer / 复制页头页脚 | One metadata entry / 一条元数据 |
| Content security / 内容安全 | Manual per-page edits / 逐页手工改 | Strict CSP by default + build gate / 默认严格 CSP + 构建门禁 |
| Undo a bad publish / 发错回滚 | Restore files by hand / 手工恢复文件 | Backup + one rollback command, no manual file restore / 备份 + 一条回滚命令，无需手工恢复文件 |
| Entry-page payload / 入口页体积 | Depends on hand-written markup / 取决于手写质量 | 1,243 B gzipped / gzip 1,243 B |

---

## What you get / 能做什么

- **One home page that stays fast / 一个快的入口页**：static HTML from nginx, no Node process in production. The entry HTML is **1,243 B gzipped**; its HTML + CSS + JS together are **4,681 B gzipped** (the whole build's core assets are 158.7 KB gzipped). nginx 直出静态 HTML，生产无常驻 Node；入口 HTML gzip 1,243 B，入口页 HTML+CSS+JS 合计 4,681 B（整个构建的核心资源为 158.7 KB gzip）。
- **A password generator that keeps input local / 输入不离本的密码生成器**：two verified algorithms (legacy and v2), 4–32 characters, no network request, no storage, no cookie. The page and both scripts are served from the same origin under strict CSP. 两种已逐例校验的算法（旧版与花密 v2），4–32 位，不联网、不写存储、不读 cookie；页面与两个脚本同源提供，走严格 CSP。
- **A concert tracker that reads only local data / 只读本地数据的演唱会行程页**：one page with a dual-track timeline, show stats and a countdown; data comes from read-only local JSON files, with no external request or telemetry. The path serves strict CSP with no `unsafe-inline` exception; Lighthouse mobile scored **94 performance / 100 accessibility**. 双轨时间轴、演出统计与倒计时同页呈现；数据来自只读本地 JSON，不外联、无遥测；该路径走严格 CSP、无 `unsafe-inline` 豁免，Lighthouse 移动端 performance 94 / accessibility 100。
- **One shell for every tool / 一套外壳**：adding a tool is one entry in `src/data/tools.ts`; the entry page, shared components and deploy scripts live in one place. 新增工具只加一条元数据，入口页、共享组件与部署脚本都在一处。
- **Strict by default / 默认严格**：strict CSP on the base paths, and a build gate (`npm run check:dist`) that rejects inline styles or scripts, `on*=`, `style=`, `javascript:` and external URLs before they ship. 基座路径严格 CSP，构建门禁在发布前拒绝内联、事件属性与外链。
- **Pointer effects that know when to stop / 会停的指针特效**：four decorative layers on a desktop fine pointer (grid reveal, spotlight, crosshair, X/Y readout); touch and reduced-motion get the static grid. The script is **865 B gzipped** (included in the 4,681 B entry-page total) and makes no network request, writes no storage and reads no cookie. 桌面精细指针下四层装饰；触屏与减少动效只留静态网格。脚本 gzip 865 B（已计入入口页 4,681 B 合计），不联网、不写存储、不读 cookie。
- **Deploys with an undo button / 可回滚部署**：path guards, backups, an `nginx -t` gate, automatic rollback on failure, and a sandbox suite that injects failures to prove each guard. 路径护栏、备份、nginx 门禁、失败自动回滚，沙箱用故障注入逐项验证。
- **Works on a phone and a keyboard / 手机与键盘可用**：375 px single column, no horizontal scroll, ≥ 44 px card targets, visible focus rings. The entry page scores Lighthouse mobile **100 performance / 100 accessibility**; the concert tracker scores **94 / 100**. 375px 单列、无横向滚动、触控目标 ≥44px、焦点环可见。入口页 Lighthouse 移动端 performance 100 / accessibility 100；演唱会行程页 94 / 100。

> [!NOTE]
> Only three pages are built here: the entry page, `/password-generator/` and `/concert-tracker/`. The six cards in `src/data/tools.ts` are starter entries — the other four point to tools you deploy yourself; replace them with your own. Screenshots show an example deployment with a neutral demo brand (`Homebase`) and demo data (`example.site`); no real accounts or internal-only wording appear.
> 本仓库只构建三个页面：入口页、`/password-generator/` 与 `/concert-tracker/`。`src/data/tools.ts` 的六张卡是示例条目，其余四张指向你自己部署的工具；替换成你自己的即可。截图为示例部署，采用中性演示品牌（`Homebase`）与演示数据（`example.site`），不含真实账号或内网专属字样。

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
| [`pg-1440.png`](docs/screenshots/pg-1440.png) | Password generator, desktop; lime accent shifted to `#c2ff6b` / 密码生成器桌面；强调色微移至 `#c2ff6b` |
| [`pg-375.png`](docs/screenshots/pg-375.png) | Password generator, 375 px single column / 密码生成器 375px 单列 |
| [`pg-1440-reduced.png`](docs/screenshots/pg-1440-reduced.png) / [`pg-375-touch.png`](docs/screenshots/pg-375-touch.png) | Same tiers as the entry page: static grid on reduced motion and touch / 与入口页相同档位：减少动效与触屏只留静态网格 |
| [`ct-1440.png`](docs/screenshots/concert-tracker/ct-1440.png) / [`ct-375.png`](docs/screenshots/concert-tracker/ct-375.png) | Concert tracker (deep-space glow): desktop and 375 px / 演唱会行程页（深空炽光）：桌面与 375px |
| [`ct-1440-reduced.png`](docs/screenshots/concert-tracker/ct-1440-reduced.png) / [`ct-375-reduced.png`](docs/screenshots/concert-tracker/ct-375-reduced.png) | Concert tracker reduced-motion: same content, animations frozen / 演唱会行程页减少动效：内容不变、动效定格 |

---

## Accessibility / 可访问性

- **Keyboard / 键盘**：Tab reaches the six cards in data order; `:focus-visible` draws a 2 px lime ring with 3 px offset; there is no `outline: none` anywhere. Tab 依次到达六张卡，焦点环 2px 柠檬绿、偏移 3px，全局没有 `outline: none`。
- **Contrast / 对比度**：body text **18.50:1**, muted text **5.96:1** on the background and **5.79:1** on panels (meets WCAG AA; 7:1 is an internal goal, not an AA requirement), accent **17.72:1**. The focus ring is non-text, 17.72:1 (needs ≥ 3:1). 焦点环为非文本，17.72:1（需 ≥3:1）。正文 18.50:1，muted 5.96 / 5.79:1（过 AA；7:1 是内部目标，非 AA 要求），强调色 17.72:1。
- **Motion / 动效**：`prefers-reduced-motion: reduce` removes every pointer layer and card transition. 减少动效时关闭全部指针特效层与卡片过渡。
- **Touch / 触屏**：375 px single column, no horizontal scroll, ≥ 44 px card targets, no sticky hover. 375px 单列、无横向滚动、触控目标 ≥44px、无粘滞 hover。
- **Audit / 审计**：Lighthouse 13.8.0 mobile — entry page: Performance **100**, Accessibility **100**; concert tracker: **94 / 100**. Raw JSON: [`docs/screenshots/entry-lighthouse-mobile.json`](docs/screenshots/entry-lighthouse-mobile.json) and [`docs/screenshots/concert-tracker/ct-lighthouse-mobile.json`](docs/screenshots/concert-tracker/ct-lighthouse-mobile.json). Manual evidence: [`docs/visual-verification.md`](docs/visual-verification.md) and [`docs/visual-verification-concert-tracker.md`](docs/visual-verification-concert-tracker.md). 审计：Lighthouse 13.8.0 移动端——入口页 performance 100、accessibility 100；演唱会行程页 94 / 100；原始 JSON 与人工证据见上述链接。

---

## Quick start / 快速开始

**Requirements / 环境要求**

- Node **≥ 22.23.4** (the minimum declared in `package.json`; tested with 24.24.0, use a current LTS — earlier 22.x patches are untested) / Node **≥ 22.23.4**（`package.json` 的 `engines`；以 24.24.0 验证，建议用当前 LTS）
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

These commands were last verified on **2026-12-18** (macOS, Node 24.24.0): `npm test` is **61/61**, `npm run build` builds **3 pages**, and `check:dist` reports **13 files (3 HTML, 3 CSS, 4 JS, plus 3 data JSON)**; the whole build's core assets are **158.7 KB gzipped (≤ 200 KB)**, while the entry page's own HTML+CSS+JS is **4,681 B gzipped**.
以上命令最近于 **2026-12-18** 在本机实际运行（macOS，Node 24.24.0）：`npm test` **61/61**，`npm run build` 构建 **3 个页面**，`check:dist` 报告 **13 个文件（3 HTML、3 CSS、4 JS，另加 3 个数据 JSON）**；整个构建的核心资源 **158.7 KB gzip（≤ 200 KB）**，其中入口页自身的 HTML+CSS+JS 为 **4,681 B gzip**。

---

## Configuration / 配置

- **Tool cards / 工具卡**：when the tool page already exists, edit `src/data/tools.ts` only; if it does not, add a page and an nginx route too. Rules: `docs/standards/base/tool-metadata.md`. 工具页已存在时只改 `src/data/tools.ts`；不存在时还要新增页面并配 nginx 路由。规则见标准文档。
- **Concert tracker / 演唱会行程页**：the page is `src/pages/concert-tracker.astro`; show data comes from the read-only `concert-tracker/data/*.json` files, and its scoped deep-space theme lives in `src/styles/concert-tracker/theme.css` (evidence: `docs/visual-verification-concert-tracker.md`). 页面在 `src/pages/concert-tracker.astro`；演出数据来自只读 `concert-tracker/data/*.json`，作用域内的深空主题在 `src/styles/concert-tracker/theme.css`（证据见 `docs/visual-verification-concert-tracker.md`）。
- **Password generator / 密码生成器**：the page is `src/pages/password-generator.astro`; `public/password-generator/crypto.js` and `app.js` are copied verbatim into `dist/` (do not reformat or bundle them — vector compatibility depends on byte-for-byte reuse). Its lime accent lives in a scoped `:root` override in `src/styles/base-v2.css`. 页面在 `src/pages/password-generator.astro`；`public/password-generator/crypto.js` 与 `app.js` 原样复制到 `dist/`（不要重排或打包，向量兼容依赖字节级复用）；青柠强调色在 `src/styles/base-v2.css` 的作用域 `:root` 覆盖里。
- **Pointer effects / 指针特效**：tier rules and the per-tier feature table live in `src/scripts/pointer-mode.js` (`PROFILE_FEATURES`); the contract is `docs/standards/base/pointer-effects.md`. 档位判定与各档特性表在 `src/scripts/pointer-mode.js`，约定见标准文档。
- **Astro build / 构建**：`astro.config.mjs` sets `output: 'static'`, `inlineStylesheets: 'never'`, `assetsInlineLimit: 0`, `assetsDir: '_astro'`. 这些选项让产物保持外链 CSS、零内联、哈希资源独立目录；细节见 `docs/architecture.md`。
- **Secrets / 密钥**：none for this base. `.env.example` documents that there are no environment-variable secrets; nginx only references certificate paths. 基座没有密钥；`.env.example` 说明无环境变量密钥，nginx 只引用证书路径。
- **nginx**：`deploy/nginx/intranet-nav.conf` is the site config source. Deploy overrides (`DIST_DIR`, `BASE_ROOT`, `BACKUP_ROOT`, `LEGACY_ROOT`, `NGINX_BIN`) are passed as environment variables to `deploy.sh` / `rollback.sh`; defaults are in `deploy/DEPLOY.md` §7.4. 站点配置源在该文件；覆盖项以环境变量传给脚本，默认值见 `deploy/DEPLOY.md` §7.4。

---

## Deployment / 部署

The shape of a deployment; replace `<...>` with your own values (including the angle brackets, or the shell reads them as redirection).

部署形态如下；把 `<...>` 换成你自己的值（连同尖括号一起替换，否则 shell 会当成重定向）。

| Placeholder / 占位符 | Meaning / 含义 | Example shape / 示例形态 |
| --- | --- | --- |
| `<host>` | SSH target / SSH 目标 | `example-host` |
| `<dist-dir>` | staging directory for the build, **outside** the site root / 构建产物暂存目录，**不在**站点根内 | `/opt/<site>-dist` |
| `<deploy-dir>` | deploy scripts on the server / 服务器上的部署脚本目录 | `/opt/<site>-deploy-scripts` |
| `<site-root>` | new-side root; `DIST_DIR` is **not** this path / 新侧站点根；`DIST_DIR` 不是这个路径 | `/var/www/<site>` |
| `<legacy-root>` | old-side root, never written / 旧侧站点根，从不写入 | `/var/www/<legacy>` |
| `<https-port>` | HTTPS port / HTTPS 端口 | `8443` |

Deploy in this order / 按顺序部署：

1. Build and gate locally: `npm ci && npm run build && npm run check:dist`. / 本机构建并跑门禁。
2. Copy `dist/` and `deploy/scripts/` to `<dist-dir>` and `<deploy-dir>` on the server. / 把产物与脚本传到服务器暂存目录。
3. Run `deploy.sh` with `DIST_DIR=<dist-dir>`: it touches files only and rolls back automatically on failure. / 运行 `deploy.sh`：只动文件，失败自动回滚。
4. Install the nginx config, run `nginx -t`, and reload. / 安装 nginx 配置、`nginx -t`、reload。
5. If the sub-page locations are not installed yet, curl-check strict CSP, then install the `/password-generator/` and `/concert-tracker/` locations and remove their legacy CSP exceptions; observe for 30 minutes. / 若子页 location 尚未安装：先 curl 确认严格 CSP，再安装 `/password-generator/` 与 `/concert-tracker/` location、删各自历史 CSP 例外；观察 30 分钟。

| Side / 侧 | Root / 根 | Serves / 提供 |
| --- | --- | --- |
| New / 新侧 | `<site-root>` | entry, password-generator and concert-tracker build output; served only by `location = /`, `location ^~ /_astro/`, `location ^~ /password-generator/` and `location ^~ /concert-tracker/` / 入口页、密码生成器与演唱会行程页产物；只由这四个 location 提供 |
| Legacy / 旧侧 | `<legacy-root>` | the tools you already run; deploy and rollback never write here / 现有工具；部署与回滚从不写入 |

> [!NOTE]
> In the reference deployment described here, only `/`, `/_astro/`, `/password-generator/` and `/concert-tracker/` are routed to the new side. Any other page you add needs its own nginx `location`, or must be served from the legacy side.
> 在本文描述的参考部署中，新侧只路由 `/`、`/_astro/`、`/password-generator/` 与 `/concert-tracker/`；新增的其他页面需要自己的 nginx location，或放旧侧。

Prerequisites / 前置：SSH access to `<host>` with sudo, **nginx** (it serves the static build; there is no Node process in production), the deploy scripts on the server, and a built `dist/`. For HTTPS, nginx also needs a certificate and key; this repository only references their paths. / 能 SSH 到 `<host>` 且有 sudo、已装 **nginx**（直出静态产物，生产没有 Node 进程）、服务器上有部署脚本、已构建 `dist/`；HTTPS 还需要证书与私钥，本仓库只引用路径。

Build and gate on the dev machine, copy the build and the scripts to the server, then deploy:
在本机构建并跑门禁，把产物与脚本传到服务器，然后部署：

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ <host>:<dist-dir>/
rsync -a deploy/scripts/ <host>:<deploy-dir>/
ssh <host> 'sudo env DIST_DIR=<dist-dir> <deploy-dir>/deploy.sh'
```

The script copy must match the tree you ship; `deploy.sh` refuses unsafe paths, backs up the new side, and rolls back automatically if `nginx -t` or reload fails. It deploys files only; installing or switching the nginx configuration is a separate step.
脚本副本必须与上线版本一致；`deploy.sh` 拒绝不安全路径、备份新侧，并在 nginx 校验或 reload 失败时自动回滚。它只部署文件；nginx 配置的安装与切换是独立步骤。

After the files are in place, install `deploy/nginx/intranet-nav.conf` on the server, run `nginx -t` and reload. For each sub-page, install its `location` and remove the legacy CSP exception only after curl confirms strict CSP (see `deploy/nginx/csp-report-only.md` §3). Overrides such as `BASE_ROOT` and `BACKUP_ROOT` are environment variables on the deploy command; defaults are in `deploy/DEPLOY.md` §7.4. `<dist-dir>` is a staging directory outside the site root, not `<site-root>`.
文件就位后再安装 `deploy/nginx/intranet-nav.conf`、`nginx -t` 并 reload；每个子页（密码生成器与演唱会行程页）的 location 与 CSP 例外须在 curl 确认严格后才调整（见 `deploy/nginx/csp-report-only.md` §3）。`BASE_ROOT`、`BACKUP_ROOT` 等覆盖项以环境变量传给部署命令，默认值见 `deploy/DEPLOY.md` §7.4；`<dist-dir>` 是站点外的暂存目录，不是 `<site-root>`。

Roll back to the latest backup / 回滚到最近一次备份：

```bash
ssh <host> 'sudo <deploy-dir>/rollback.sh'
```

> [!IMPORTANT]
> Deploy the new side **before** installing or switching nginx configuration. The new `location = /` reads `<site-root>/index.html`; the reverse order makes `/` return 404.
> **先部署新侧，再切换 nginx 配置。** 新配置的 `location = /` 直接读 `<site-root>/index.html`；反序会让 `/` 404。

Runbook for all three pages (deploy, observation window, rollback, troubleshooting) / 三个页面的运维手册（部署、观察窗、回滚、排障）：[`docs/operations.md`](docs/operations.md)。Script-level detail / 脚本细节：`deploy/DEPLOY.md`。CSP rehearsal and config rollback / CSP 预演与配置回滚：`deploy/nginx/csp-report-only.md`。

---

## Use the password generator / 使用密码生成器

**English.** Open `/password-generator/` from the entry page. Choose an algorithm: legacy (the original flow) or v2 (the default, 花密 v2, derived from your master input plus a site label). Enter a master phrase you can remember, add a distinguishing key (for example a site name), pick a length from 4 to 32, then copy the result. Nothing is uploaded or stored. "Vector compatibility" means the scripts reproduce 30 known input/output pairs from the original implementation — that is why they ship verbatim and should not be reformatted.

**中文.** 从入口页打开 `/password-generator/`。选择算法：旧版（原始流程）或 v2（默认的「花密 v2」，由主记忆串加站点代号推导）。输入你能记住的主记忆串，再填一个区分代号（如站点名），选 4–32 位长度，然后复制结果。输入不上传、不存储。「向量兼容」指脚本能复现原实现的 30 组已知输入/输出，因此脚本原样提供、不要重排。

## Adding a tool / 接入新工具

If the tool page already exists, add one `Tool` to `src/data/tools.ts`. If it does not, copy `src/templates/tool-skeleton.astro`, create the page, then register it and give nginx a way to serve it. Step-by-step guide: `docs/how-to-add-a-tool.md`.
工具页已存在时，只在 `src/data/tools.ts` 加一条 `Tool`；还没有页面时，从 `src/templates/tool-skeleton.astro` 复制新建，再登记并让 nginx 能提供该路径。分步指南见 `docs/how-to-add-a-tool.md`。

---

## FAQ / 常见问题

**Does HTTP redirect to HTTPS? / HTTP 会跳 HTTPS 吗？**
No. Plain HTTP serves the site directly; HTTPS listens on a separate port (8443 in the reference deployment). This is the documented current state, not a redirect rule. If you expose the dashboard publicly, put your own TLS certificate in front of it; this repository only references certificate paths.
不会。HTTP 直接提供站点；HTTPS 在另一个端口（参考部署里是 8443）监听。这是已记录的现状，不是跳转规则。若要对外暴露，请自备 TLS 证书；本仓库只引用证书路径。

**`/` is 404 after a config switch. What now? / 切配置后 `/` 404 怎么办？**
Deploy the new side immediately (`deploy.sh`), or roll the nginx config back (`deploy/nginx/csp-report-only.md` §4).
立即补部署新侧（`deploy.sh`），或按 `deploy/nginx/csp-report-only.md` §4 回滚配置。

**Where are backups? / 备份在哪？**
Configured by `BACKUP_ROOT` (deploy overrides, `deploy/DEPLOY.md` §7.4); restore and retention steps are in `docs/operations.md` §5.
由 `BACKUP_ROOT` 决定（部署覆盖项，见 `deploy/DEPLOY.md` §7.4）；恢复与保留见 `docs/operations.md` §5。

**Does the password generator send my input anywhere? / 密码生成器会把输入发出去吗？**
No. Generation runs in the browser from local scripts; the page makes no network request, writes no storage and reads no cookie, and the path is served with strict CSP (no `unsafe-inline`). 不会。生成在浏览器里由本地脚本完成，页面不联网、不写存储、不读 cookie，该路径使用严格 CSP（无 `unsafe-inline`）。

**How long is the observation window? / 观察窗多久？**
30 minutes: sample at switch time (t=0), then every 5 minutes for six more (t=5…30) — 7 samples total. Roll back if any path returns a status other than 200, CSP drifts or shows `unsafe-inline` / `unsafe-eval`, `time_total` exceeds 1.0 s, an allowlisted data JSON changes from 200, or nginx fails `nginx -t` / is not active. The runbook records each sample; the final verdict is confirmed only after sample 7 (see `docs/operations.md` §3–§4).
30 分钟：切流时采首样（t=0），之后每 5 分钟一次再采 6 次（t=5…30），共 7 次。任一路径状态码≠200、CSP 偏离或出现 `unsafe-inline`/`unsafe-eval`、`time_total>1.0 s`、白名单数据 JSON 从 200 变化，或 `nginx -t` 失败 / nginx 非 active，即回滚。运维手册逐次记录抽样，第 7 次后才能确认结论（见 `docs/operations.md` §3–§4）。

**Does the concert tracker send my show data anywhere? / 演唱会行程页会外传数据吗？**
No. It reads only three local files — `concert-tracker/data/status.json`, `history.json` and `artists.json`. The page makes no external request; once the legacy exception is removed, the path serves under strict CSP with no `unsafe-inline`. 不会。它只读取三个本地文件：`concert-tracker/data/status.json`、`history.json`、`artists.json`。页面不外联；历史例外移除后，该路径走严格 CSP、无 `unsafe-inline`。

**Found a security issue? / 发现安全问题怎么办？**
Do not open a public issue. Use the private reporting channel in [`SECURITY.md`](SECURITY.md). 不要提交公开 issue；按 [`SECURITY.md`](SECURITY.md) 的私密渠道上报。

**Something looks broken. Where do I look? / 出问题看哪里？**
`sudo nginx -t`, `systemctl is-active nginx`, the nginx error log (path varies by distribution), and the deploy/rollback output. Runbook: `docs/operations.md` §6.
`sudo nginx -t`、`systemctl is-active nginx`、nginx 错误日志（路径随发行版变化），以及部署/回滚脚本输出；入口页清单见 `docs/operations.md` §6。

---

## Project docs / 项目文档

- [`docs/architecture.md`](docs/architecture.md) — why a static MPA with two roots and header-driven CSP / 为什么是静态 MPA、双根与响应头驱动 CSP.
- [`docs/operations.md`](docs/operations.md) — runbook for all three pages: deploy, observe, roll back, troubleshoot / 三个页面的运维手册：部署、观察、回滚、排障.
- [`deploy/DEPLOY.md`](deploy/DEPLOY.md) — full deployment, backup, rollback and restore runbook / 完整部署、备份、回滚与恢复手册.
- [`deploy/nginx/csp-report-only.md`](deploy/nginx/csp-report-only.md) — CSP rehearsal, nginx switch and config rollback / CSP 预演、nginx 切换与配置回滚.
- [`docs/how-to-add-a-tool.md`](docs/how-to-add-a-tool.md) — add a tool in 5 minutes / 5 分钟接入新工具.
- [`docs/data-model.md`](docs/data-model.md) — `Tool` model and read-only data endpoints / `Tool` 模型与只读数据入口.
- [`docs/README.md`](docs/README.md) — documentation index (Diátaxis) / 文档索引.
- [`docs/adr/`](docs/adr/) — architecture decision records / 架构决策记录.
- [`docs/standards/base/tool-metadata.md`](docs/standards/base/tool-metadata.md) and [`docs/standards/base/pointer-effects.md`](docs/standards/base/pointer-effects.md) — tool-card and pointer-effect standards / 工具卡与指针特效标准.
- [`docs/visual-verification.md`](docs/visual-verification.md) and [`docs/screenshots/`](docs/screenshots/) — visual, accessibility and performance evidence / 视觉、可访问性与性能证据.
- [`docs/visual-verification-concert-tracker.md`](docs/visual-verification-concert-tracker.md) and [`docs/screenshots/concert-tracker/`](docs/screenshots/concert-tracker/) — concert-tracker acceptance evidence / 演唱会行程页验收证据.
- [`design-session/delivery.md`](design-session/delivery.md) — screenshot-to-brief mapping and deviations / 成品截图与 brief 的逐条对照与偏差记录.
- [`SECURITY.md`](SECURITY.md) — how to report a vulnerability privately / 如何私密上报安全漏洞.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`LICENSE`](LICENSE)

---

## License / 许可证

MIT, see [`LICENSE`](LICENSE). Third-party components keep their own licenses (Astro is MIT).
MIT，见 [`LICENSE`](LICENSE)。第三方组件沿用各自许可证（Astro 为 MIT）。
