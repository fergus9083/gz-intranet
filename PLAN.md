# PLAN｜gz-intranet-frontend

- 项目根：`/Users/fergus/Documents/opencode/广州服务器内网化改造`
- 档位：完整（Web）
- 接入点：现有项目新功能（基座 + 入口页；六工具不改）
- 台账位置：`/Users/fergus/Documents/opencode/广州服务器内网化改造/PLAN.md`
- 并行预算：`MAX_PARALLEL=4`

> 每个 ticket 是 **tracer bullet（垂直切片）**：窄而完整地穿过所需各层，做完可演示或可验证；不是某一层的横切。一个 ticket 应能在**一个全新上下文窗口**内完成。`阻塞于` 只写真正卡住它的 ticket；**frontier**＝阻塞项全部 `done` 的 ticket。同批文件互斥（按目录边界判断，含目录与目录内文件视为重叠）。共享文件由主窗口串行改。

## 决策摘要（S3 已确认）

- ADR-0001（Astro 7 静态 MPA）、ADR-0002（CSP 严格基座 + 旧路径逐条豁免）→ **已确认**。
- 视觉方向「深空仪表台 · 单点信号」→ **已确认**，按 `design-session/brief.md` + `visualizations/prototype/` 落地。
- 部署拓扑 → **新旧两侧物理分离**：旧侧 `/var/www/html` 默认根、零改动；新侧 `/var/www/base` 只由 `location = /` 与 `location ^~ /_astro/` 提供；部署 / 回滚只写新侧。
- `/birthday/` 的 `onsubmit` → **不动模板、记既有缺陷、不新增 `script-src` 豁免**。
- 7 枚 ticket 的粒度与阻塞边 → 用户确认合适。

## 批次划分

### 批次 B1（frontier，prefactor 先行）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T0 | 基座骨架与构建门禁 | `package.json`、`package-lock.json`、`astro.config.mjs`、`tsconfig.json`、`scripts/` | 无 | `npm ci && npm run build && npm run check:dist` 成功；产物无 inline；版本精确锁 | done |

### 批次 B2（等 B1 合并后；三枚互斥并行）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T1 | 入口页端到端 | `src/`（页面/布局/组件/`styles/base-v2.css`/`data/tools.ts`） | T0 | 六卡、375px/桌面、焦点环、零 inline/外链、六链接不 404 | done |
| T3 | nginx CSP 与安全头（两侧拓扑） | `deploy/nginx/` | 无 | 基座严格 CSP；三条旧路径仅 `style-src` 豁免；旧路径/alias 逐字保留；`nginx -t` 通过；无重复 server 块 | done |
| T4 | 部署与回滚脚本 | `deploy/scripts/`、`deploy/DEPLOY.md` | 无 | 只写新侧；备份/回滚 ≤5 分钟；`bash -n` 通过；无明文密钥 | done |

### 批次 B3（等 B2 合并后；两枚互斥并行）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T2 | 工具骨架第二消费者 | `src/pages/tool-skeleton.astro`（仅此新文件） | T1 | 第二页复用共享页头/页脚；构建通过；零 inline | done |
| T6 | 视觉与可访问性验收 | `docs/visual-verification.md`、`docs/screenshots/` | T1 | 375/桌面截图按 brief §8 四条核对；键盘走查；Lighthouse；gzip ≤200KB | done |

### 批次 B4（等 B3 合并后）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T5 | README 与接入指南 | `README.md`、`docs/how-to-add-a-tool.md` | T1, T2 | README 五部分；按文档可在不改基座核心下挂入新页面 | done |

## Ticket 细则

### T0 基座骨架与构建门禁

**要交付的端到端行为**：开发者克隆仓库后，用一条命令安装、构建并自检，得到纯静态、无内联、可部署到 nginx 的 `dist/`；版本锁定，依赖审计通过。

**阻塞于**：无（prefactor，第一批）

**验收**：

- [ ] `npm ci` 从 `package-lock.json` 安装成功；`astro` 精确锁 `7.5.2`，Node 要求 ≥ 22.23.4 写入 README。
- [ ] `astro.config.mjs`：`output:'static'`、`build.inlineStylesheets:'never'`、`vite.build.assetsInlineLimit:0`、`assetsDir:'_astro'`。
- [ ] `scripts/check-dist.mjs` 对含 `<style>`、无 `src` 的 `<script>`、`on*=`/`style=`/`javascript:`、`http(s)://` 外链的 fixture 返回失败；对干净 `dist/` 返回成功。
- [ ] `npm run build && npm run check:dist && npm audit --audit-level=high` 全绿。
- [ ] 不安装 UI 库 / Tailwind / Preact / 外部字体 / 遥测。

**备注**：`package.json` 的脚本入口由本 ticket 一次性写好（`dev`/`build`/`preview`/`check:dist`）；`.gitignore`/`.env.example` 由主窗口串行前置，本 ticket 不改。

### T1 入口页端到端

**要交付的端到端行为**：打开 `/` 看到六张工具卡组成的「深空仪表台」入口页：375px 单列无横向滚动、桌面自适应网格、键盘焦点环可见、点卡片进入对应工具，且页面零 inline、零外链。

**阻塞于**：T0

**验收**：

- [ ] `src/pages/index.astro` + `BaseLayout` + `SiteHeader`/`SiteFooter`/`ToolCard`/`ToolGrid` 渲染六条工具元数据（顺序同 `S3-arch.md` §3.2）。
- [ ] 视觉按 `design-session/brief.md`：令牌取自 `src/styles/base-v2.css`；页头细网格 + 右下唯一琥珀信号徽标；间距 8/13/21 与 48:12；hover/focus 边框转青蓝；`:focus-visible` 用 `outline: 2px solid var(--accent); outline-offset: 2px`，无裸 `outline: none`；`prefers-reduced-motion` 取消动效。
- [ ] 375px 单列、无横向滚动、触控目标 ≥44px；桌面 `max-width:720px`、`repeat(auto-fill, minmax(260px, 1fr))`。
- [ ] 六个 href 为同源绝对路径 `/password-generator/`、`/software-tracker/`、`/birthday/`、`/concert-tracker/`、`/go-quota/`、`/ai-radar/`。
- [ ] `npm run build && npm run check:dist` 通过；`dist/` 无 `<style>`、无裸 `<script>`、无 `on*=`/`style=`/`javascript:`/外链；旧 `assets/css/base.css` 未被修改。
- [ ] 不完整项：浏览器截图由 T6 负责，本 ticket 只交付可构建页面。

**备注**：视觉可直接参照 `design-session/visualizations/prototype/`（非产品代码，仅作视觉参照）。

### T3 nginx CSP 与安全头（两侧拓扑）

**要交付的端到端行为**：同一 nginx server 内，用户访问 `/` 与新侧哈希资源走新根 `/var/www/base`，访问六个旧工具与数据接口走旧根 `/var/www/html`；基座 CSP 严格，旧路径仅必要 `style-src` 豁免，配置无重复 server 块，`nginx -t` 通过。

**阻塞于**：无

**验收**：

- [ ] 默认 `root /var/www/html`；`location = /` 与 `location ^~ /_astro/` 用 `root /var/www/base`；其余路径与 `../assets/css/base.css` 解析保持旧侧。
- [ ] `/birthday/` 的 301 与 `include /etc/nginx/snippets/birthday-v2.1-location.conf`、四个 `data` alias（software-tracker / concert-tracker / go-quota / ai-radar）逐字保留。
- [ ] `map $uri $csp` + `add_header Content-Security-Policy $csp always;`：基座无 `unsafe-inline`/`unsafe-eval`；仅 `/password-generator/`、`/concert-tracker/`、`/go-quota/` 放宽 `style-src`；`/ai-radar/`、`/software-tracker/` 走 report-only 预演（脚本见 `deploy/nginx/csp-report-only.md`）；`/birthday/` 不新增豁免。
- [ ] 补齐安全头与 `server_tokens off;`、`/_astro/` 长缓存；清理 `sites-enabled/gz-intranet.bak.2026-12-16`；`sudo nginx -t` 通过。
- [ ] HTTP:80 不新增盲跳 HTTPS（HTTPS 在 8443 非 443，S7 实测）。

**备注**：`deploy/nginx/gz-intranet.conf` 是配置源；上线前用 `Content-Security-Policy-Report-Only` 逐工具预演，切换强制由 S5/S7 执行。本 ticket 不执行部署。

### T4 部署与回滚脚本

**要交付的端到端行为**：运维用一条命令把新侧产物安全上线，另一条命令在 5 分钟内回滚；全程不触碰旧侧 `/var/www/html`。

**阻塞于**：无（依赖 S3 已确认的两侧分离决策，非 ticket）

**验收**：

- [ ] `deploy.sh` 只写 `/var/www/base`：备份当前新侧 → 同步 `dist/` → `nginx -t` → reload；禁止对 `/var/www/html` 用 `rm -rf` / `--delete`。
- [ ] `rollback.sh` 把备份的新侧切回，≤5 分钟，不涉及旧侧。
- [ ] `deploy/DEPLOY.md` 写明部署用户（sudo）、路径 `/var/www/base`、备份位置、回滚步骤、权限（`root:root 755`、`www-data` 只读）。
- [ ] `bash -n deploy/scripts/*.sh` 通过；无明文密钥；两侧根权限说明与 `S3-arch.md` §2 一致。

### T2 工具骨架第二消费者

**要交付的端到端行为**：开发者打开一个示例页面，看到与入口页相同的页头/页脚；它作为「接入一个新工具」的骨架模板，证明共享组件在 ≥2 个消费者中复用。

**阻塞于**：T1

**验收**：

- [ ] 新增 `src/pages/tool-skeleton.astro`，复用 `BaseLayout` + `SiteHeader` + `SiteFooter`，不改 T1 声明的文件。
- [ ] 构建通过、产物零 inline、零外链。
- [ ] 页面结构足以让 T5 的接入文档引用为新工具模板。

### T6 视觉与可访问性验收

**要交付的端到端行为**：有一份可复核的验收报告与截图，证明入口页在 375px 与桌面满足 brief §8 四条结构约束、键盘可达、对比度与性能达标；环境不足时明确记录阻塞而非谎报。

**阻塞于**：T1

**验收**：

- [ ] 第一步确认浏览器 / playwright 可用；不可用则 `blocked:<需浏览器环境>`，并在报告中写明未做真实截图。
- [ ] 375px 与桌面各一组截图，逐条核对 brief §8：间距 8/13/21、区块 48px/卡内 12px、页头右下唯一琥珀徽标、375px 单列无横向滚动且触控 ≥44px。
- [ ] Tab 可达六卡、`:focus-visible` 环可见；正文与 muted 对比 ≥4.5:1（目标 ≥7:1），焦点环 ≥3:1。
- [ ] Lighthouse 移动端性能 / 可访问性 ≥90（若工具可用）；入口页核心资源 gzip ≤200KB；六 href 不 404（本地预览或现网核对）。

### T5 README 与接入指南

**要交付的端到端行为**：一份 README 覆盖开发 / 构建 / 部署 / 回滚 / 接入五部分；开发者按接入文档，不改基座核心即可挂入一个新工具页面。

**阻塞于**：T1, T2

**验收**：

- [ ] `README.md` 五部分齐全，写明 Node ≥22.23.4、`npm ci` / `build` / `check:dist`、两侧根路径与部署用户、回滚、`base.tool-metadata` 标准与 `tool-skeleton.astro` 模板。
- [ ] `docs/how-to-add-a-tool.md` 给出从「加一条工具元数据」到「可见新卡」的可执行步骤，明确何时需要新页面、何时只改 `tools.ts`。
- [ ] 文档不含明文密钥、不外链 CDN。

## 串行保留项（主窗口串行改，不进并行批次）

- [ ] 前置提交干净 BASE：S0–S3 产物当前多为未跟踪，主窗口先提交，否则工作树子代理看不到 `brief` / `CONTEXT` / `PLAN` / ADR / 标准。
- [ ] 基线核对：本地 `758c42c`（+ 未跟踪目录）与生产 `5ca76d4` 差异，S7 部署前对齐。
- [ ] `.gitignore`：在现有规则上追加 `.env*`、`.db`/`.sqlite*`、日志、dump、`*.bak`、`dist/`、`node_modules/`（`.env.example` 例外保留）。
- [ ] `.env.example`：只有说明「基座无环境变量密钥」的注释，无键名明文。
- [ ] `CONTEXT.md` 边界规则 9（两侧部署分离）已由 S3 写入；ADR-0001/0002 状态更新、ADR-0003 新增由 S3 写入。
- [ ] 依赖清单 / 配置骨架：`package.json` 等由 T0 在各批 BASE 前提交；子代理不得安装新依赖或改配置骨架。

## PLAN 自检（需求的单元测试；打勾由评审者完成，生成者不预勾）

- [ ] 每个 ticket 的验收标准独立可测（命令或用户可见行为）。[Spec §5]
- [ ] 成功标准「入口页新基座构建产出、375px 与桌面可用」映射到 T1 + T6。[Spec §2]
- [ ] 成功标准「共享组件 ≥2 消费者复用」映射到 T2。[Spec §2]
- [ ] 成功标准「单命令开发/构建、纯静态产物」映射到 T0。[Spec §2]
- [ ] 成功标准「产物无 inline script/style/on*」映射到 T0（门禁）+ T1（页面）。[Spec §6]
- [ ] 成功标准「基座 CSP 无 unsafe-inline/eval、旧路径豁免逐条记录」映射到 T3 + ADR-0002。[Spec §6]
- [ ] 成功标准「无外部 CDN / 字体 / 遥测」映射到 T1 + T0（检查脚本）。[Spec §6]
- [ ] 成功标准「依赖有锁文件、审计无 high/critical」映射到 T0。[Spec §6]
- [ ] 成功标准「无明文密钥」映射到串行 `.gitignore`/`.env.example` + T4（脚本）。[Spec §6]
- [ ] 成功标准「六工具入口可访问、无 404」映射到 T1 + T6。[Spec §2]
- [ ] 成功标准「最小权限、部署用户与路径书面说明」映射到 T4 + S3-arch §2.4。[Spec §6]
- [ ] 成功标准「接入新工具文档 + README 五部分」映射到 T5。[Spec §2]
- [ ] 成功标准「gzip ≤200KB、Lighthouse ≥90」映射到 T6（数值待确认）。[Spec §6][Assumption]
- [ ] 成功标准「WCAG 2.1 AA 基线」映射到 T1（焦点/对比）+ T6（走查）。[Spec §6][Assumption]
- [ ] 成功标准「回滚 ≤5 分钟」映射到 T4。[Spec §6][Assumption]
- [ ] 成功标准「静态直出、无常驻 Node/SSR」映射到 T0 + T3 + T4。[Spec §6]
- [ ] 成功标准「炫酷方向不进实现前定稿」映射到已确认 brief + T1。[Gap]
- [ ] 成功标准「旧工具样式兼容策略有文档」映射到 S3-arch §2 + T5。[Assumption]
- [ ] 成功标准「数据接口行为不变」映射到 T3（alias 逐字保留）。[Spec §6]
- [ ] 成功标准「入口页中文为主、结构不写死」映射到 T1 + `base.tool-metadata`。[Assumption]
- [ ] 不可妥协项各有承接（安全 / 性能 / 可访问性 / 数据 / 技术栈禁令均见上列）。[Spec §6]
- [ ] 删除 / 并发 / 部分失败 / 权限边界在受影响实体上有 ticket：部署覆盖（T4）、inline 失败（T0/T1）、权限（T4）、six-link（T6）。[Spec §6]
- [ ] 非目标没有被 ticket 偷偷扩大范围：无六工具页改动、无后端 / 数据变更、无新 API。[Spec §3]
- [ ] 清单条目问需求质量、不以 Verify/Test/Confirm/Check 开头，带 `[Spec §X.Y]` 等标记且 ≥80% 可追溯（本清单 24 条均带标记）。
- [ ] 成文清单 24 条，在默认 15–25 区间内，未预勾。

## 状态标记

`todo` → `doing` → `review` → `done`；异常用 `blocked:<原因>`。
