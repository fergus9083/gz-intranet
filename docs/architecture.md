# Architecture / 架构说明

> Type / 类型: explanation（讲清为什么这样设计）. Readers / 读者: new users and contributors.
> 决策原文见 [`adr/`](adr/)；本页只解释取舍，不重复 ADR 全文。

## 1. Why a static multi-page app / 为什么是静态多页站

**English.** Both the entry page and the password generator are prebuilt HTML served directly by nginx. There is no Node process, database, or application server in production: the only moving parts are nginx and the deploy scripts. A static MPA keeps the attack surface small, makes rollback a file copy, and lets each tool stay an independent page with its own lifecycle.

**中文.** 入口页与密码生成器都是预先构建好的 HTML，由 nginx 直出。生产环境没有 Node 进程、数据库或应用服务器，只有 nginx 与部署脚本在动。静态 MPA 把攻击面压到最小，回滚退化成一次文件拷贝，每个工具仍是独立页面、各自演进。

## 2. Why two physical roots / 为什么要两个物理根

**English.** The legacy root keeps the six existing tools, their CSS and data aliases untouched. The new root holds only build output for pages this project owns. Deploy and rollback write only the new root; the legacy root is never a target. That boundary is what makes "undo" safe: a bad deploy cannot damage tools outside this project's scope.

**中文.** 旧侧保留六个既有工具、它们的样式与数据 alias，原样不动；新侧只放本项目负责的页面产物。部署与回滚只写新侧，旧侧永不是写入目标。正是这条边界让「回滚」安全：一次失败的部署不会伤到项目范围之外的工具。

See / 见 [`adr/0003-two-root-deployment-topology.md`](adr/0003-two-root-deployment-topology.md).

## 3. Why CSP comes from an nginx response header / 为什么 CSP 由 nginx 响应头发送

**English.** The acceptance check reads `curl -sI`, so the policy must be a response header, not an Astro `<meta>` tag. A `map $uri $csp` assigns a strict default and keeps only a short, explicit list of legacy exceptions; any `location` that adds its own headers repeats the full set because nginx stops inheriting once a `location` has `add_header`. The password generator has no exception at all — it loads same-origin external scripts and ships zero inline code.

**中文.** 验收看的是 `curl -sI`，所以策略必须是响应头，不能是 Astro 的 `<meta>`。`map $uri $csp` 给出严格默认值，只为少量旧路径保留显式豁免；任何自带 `add_header` 的 `location` 都会重复全套安全头，因为 nginx 一旦在 location 内加头就不再继承。密码生成器没有任何豁免：脚本同源外链，产物零内联。

See / 见 [`adr/0002`](adr/0002-csp-strict-base-legacy-exceptions.md) and / 与 [`adr/0005`](adr/0005-csp-header-and-same-origin-scripts.md).

## 4. How the password generator stays compatible / 密码生成器怎样保持兼容

**English.** `public/password-generator/crypto.js` and `app.js` are copied verbatim into `dist/`; they are neither bundled nor reformatted. Vector compatibility (30/30 against the legacy implementation) depends on those bytes. The page is a normal Astro page with same-origin `<script src>` tags. Its only visual difference from the entry page is a scoped `:root` token override (lime accent `#d6ff4b` → `#c2ff6b`); structure, fonts, contrast and the built-in gate are unchanged.

**中文.** `public/password-generator/crypto.js` 与 `app.js` 原样复制进 `dist/`，不打包、不重排；30/30 的向量兼容依赖这些字节不变。页面就是普通 Astro 页，用同源 `<script src>` 引用脚本。它与入口页唯一的视觉差别是一段作用域 `:root` 令牌覆盖（强调色 `#d6ff4b` → `#c2ff6b`）；结构、字体、对比度与门禁都不变。

See / 见 [`adr/0004-reuse-verified-crypto.md`](adr/0004-reuse-verified-crypto.md) and / 与 `docs/standards/base/scoped-token-delta.md`.

## 5. What keeps the build honest / 构建门禁

**English.** `npm run check:dist` rejects inline styles/scripts, `on*=`, `style=`, `javascript:` and external URLs before a build can ship. `npm test` covers the gate and the pointer tiers. Both run in CI, and the commands in the README were re-run on 2026-12-18 (42/42 tests; 6 output files).

**中文.** `npm run check:dist` 在发布前拒绝内联样式/脚本、`on*=`、`style=`、`javascript:` 与外链。`npm test` 覆盖门禁与指针档位，两者都在 CI 运行；README 中的命令已于 2026-12-18 重跑（测试 42/42，产物 6 个文件）。
