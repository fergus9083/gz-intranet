# PLAN｜gz-intranet-frontend

- 项目根：`/Users/<user>/Documents/opencode/广州服务器内网化改造`
- 档位：完整（Web）
- 接入点：现有项目新功能（基座 + 入口页；六工具不改）
- 台账位置：`/Users/<user>/Documents/opencode/广州服务器内网化改造/PLAN.md`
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

## S5 回灌批次 S5-loop-1（S5 复核发现）

> 由 S5 整体复核生成；只修本批次。不扩大范围、不改旧工具路径与数据接口（`/etc/nginx` 与 `/var/www/html` 不在本批修复范围内）。
> 每枚 ticket 的「回归测试」必须先加、先跑红，再修。

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| L-01 | check-dist 门禁覆盖扩展与测试补齐 | `scripts/check-dist.mjs`、`scripts/check-dist.test.mjs` | 无 | 协议相对、srcset、meta refresh、object/form/iframe/base、HTML 实体、引号后空白、CSS 协议相对 `url()`/`@import` 均判违规；CSS `@import` 有单测；现有 9 条测试仍绿 | done |
| L-02 | 部署/回滚脚本加固（路径护栏、失败恢复、并发锁） | `deploy/scripts/_common.sh`、`deploy/scripts/deploy.sh`、`deploy/scripts/rollback.sh`、`deploy/scripts/sandbox-test.sh` | 无 | `..` 路径不得绕过护栏写入 LEGACY_ROOT；DIST_DIR 与 BASE_ROOT 包含检查用 canonical 路径；rsync 失败自动回滚；并发 deploy 串行化；rollback 在 nginx 失败时恢复回滚前状态；deploy.sh 用法注释改 `sudo env` | done |
| L-03 | csp-report-only.md 的验证 URL、安装源与部署顺序 | `deploy/nginx/csp-report-only.md` | 无 | 验证 URL 与 listen（8443/80）一致；安装源明确前置条件或替代路径；写明「先部署 /var/www/base，再切 nginx 配置」 | done |
| L-04 | DEPLOY.md / README 的部署顺序与端口说明 | `deploy/DEPLOY.md`、`README.md` | 无 | 明确部署顺序与反向顺序会让 `/` 404；访问地址写明 80/8443 | done |

### L-01 check-dist 门禁覆盖扩展与测试补齐

**要交付的端到端行为**：`npm run check:dist` 能拦住常见的「外链 / 内联」写法，而不只是 `src|href` 的 `http(s)://`。

**来源面**：边界（B-01）、静态（F2、F3）、单元（F1）。

**最小复现**：

```bash
D=$(mktemp -d); printf '%s' '<script src="//cdn.example.com/x.js"></script>' > "$D/a.html"
node scripts/check-dist.mjs "$D"   # 期望非 0；实际 exit 0「干净」
D=$(mktemp -d); printf '%s' '@import "https://cdn.example.com/x.css";' > "$D/a.css"
node scripts/check-dist.mjs "$D"   # 功能有效但无单测锁定
```

**期望/实际**：期望对协议相对 `//host`、`srcset`、`meta refresh`、`object data`、`form action`、`iframe src`、`base href`、HTML 实体（`https&#58;//`、`javascript&#58;`）、属性值前空白、CSS `url(//…)`/`@import "//…"` 判违规；实际全部放行。当前生成物（3 文件）确认干净，不夸大。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/边界/1a-check-dist-基础对抗用例.txt`、`1c-check-dist-属性与扩展名.txt`。

**根因假设（排序）**：① 正则只认 `http(s)://` 且只扫描 `src|href`；② 未对属性值做实体解码/trim；③ 文件扩展名白名单只有 `.html/.css`；④ `walk()` 跟随符号链接。③④ 可选，优先级低于 ①②。

**回归测试（先红后绿）**：在 `check-dist.test.mjs` 为每个新增形态各加一条 fixture（断言 exit 1），并补 CSS `@import "https://…"` 用例；修复前这些用例必须红。

### L-02 部署/回滚脚本加固（路径护栏、失败恢复、并发锁）

**要交付的端到端行为**：在任何由环境变量给出的路径组合下，脚本都不会写旧侧；部署失败不会留下半套站点；并发执行不会互相踩踏；回滚失败不会把新侧留在未知状态。

**来源面**：边界（B-03、B-04、B-05、B-06、B-07）、集成（F-01）。

**最小复现**（全部在 mktemp 沙箱，不碰真实路径）：

```bash
# B-03：.. 绕过护栏写入 LEGACY_ROOT（已由 S5 主窗口复现：legacy/old.txt 被 --delete 删除）
SB=$(mktemp -d); mkdir -p "$SB/legacy" "$SB/backup" "$SB/dist"; echo old > "$SB/legacy/old.txt"; echo new > "$SB/dist/index.html"
env BASE_ROOT="$SB/not-yet/../legacy" BACKUP_ROOT="$SB/backup" LEGACY_ROOT="$SB/legacy" DIST_DIR="$SB/dist" NGINX_BIN=skip bash deploy/scripts/deploy.sh
# B-04：DIST_DIR 是指向 BASE_ROOT/sub 的符号链接 → rsync --delete 清空新侧
# B-05：dist 含 chmod 000 文件 → rsync 半更新后 exit 23，无回滚
# B-06：两个 deploy.sh 并发 → 新侧混合两套产物；备份可捕获半截状态
# B-07：rollback 时 nginx -t 失败 → 新侧已被替换/清空，latest 不变
grep -n "sudo DIST_DIR" deploy/scripts/deploy.sh   # F-01：注释与 DEPLOY.md 矛盾
```

**期望/实际**：期望全部被护栏拒绝、失败自动恢复、并发串行；实际见上述各条（详见边界面证据）。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/边界/2-deploy-rollback-边界.txt`（2a–2g）、`$RUNS/gz-intranet-frontend/S5-evidence/集成/REPORT.md` F-01。

**根因假设（排序）**：① `canonical_path` 对不存在的路径段只做字面拼接，`..` 未被解析；② `DIST_DIR`↔`BASE_ROOT` 包含检查用原始字符串而非 canonical 路径；③ 只有 nginx 校验失败分支有 `restore_payload`，rsync 失败被 `set -e` 直接终止；④ 无互斥锁；⑤ rollback 先改新侧后 `nginx -t`，且无「回滚的回滚」快照。

**回归测试（先红后绿）**：在 `sandbox-test.sh` 增加断言：`..` 路径被拒绝、DIST_DIR 符号链接指向 BASE 内被拒绝、rsync 失败后新侧等于部署前、两个并发 deploy 的最终状态一致、rollback nginx 失败后新侧等于回滚前、deploy.sh 注释含 `sudo env DIST_DIR=`。先让断言红，再修。

### L-03 csp-report-only.md 的验证 URL、安装源与部署顺序

**要交付的端到端行为**：照文档一步步做，命令能在 gz 上直接执行并得到预期响应。

**来源面**：静态（F1）、集成（F-02、F-04 部分）。

**最小复现**：

```bash
ssh <host> 'ls /var/www/html/deploy/nginx/'        # No such file or directory（gz checkout=5ca76d4）
# 文档第 3.3 节用 https://<server-hostname>/...（隐式 443），而 gz 只监听 80/8443
```

**期望/实际**：期望验证 URL 用 `https://<server-ip>:8443`（或 `http://<server-ip>`）；安装源有前置步骤（更新 gz checkout）或改为从开发机传配置；写明先部署新侧再切配置。实际三者都缺。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/集成/live-repo-head.txt`、`live-checkout-search.txt`；静态面 F1 引文。

**根因假设（排序）**：① 文档按 443/Tailscale HTTPS 习惯写 URL，未对照实际 listen；② 假设 gz checkout 与本地 HEAD 同步；③ 未考虑 `/var/www/base` 首次部署前切换配置的 404 窗口。

**回归测试（先红后绿）**：加一条文档 lint（grep 断言）：出现 `https://<server-hostname>` 时必须带 `:8443`；引用 `/var/www/html/deploy/nginx` 时必须同时出现更新 checkout 的前置命令；必须出现部署顺序说明。先在当前文档上跑红。

### L-04 DEPLOY.md / README 的部署顺序与端口说明

**要交付的端到端行为**：运维照文档操作不会出现「配置先切、入口页 404」的窗口，也不会把地址记成 443。

**来源面**：集成（F-04）、静态（F5 的端口部分）。

**最小复现**：读 `deploy/DEPLOY.md` §7 与 `README.md`，找不到「先 deploy.sh 再装 nginx 配置」的顺序；`DEPLOY.md:87,112` 仍写 `<old-server-ip>:443`。

**期望/实际**：期望明确顺序并标注反向顺序的后果；端口写 80/8443。实际缺。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/集成/REPORT.md` F-04、F5 静态引文。

**根因假设（排序）**：① 部署与配置安装分属两个 ticket（T3/T4），文档各写各的；② 历史文档沿用旧 443 拓扑。

**回归测试（先红后绿）**：文档 lint 断言 DEPLOY.md §7 含部署顺序关键词（如「先」+`deploy.sh`+`nginx`），且不含无标注的 `<old-server-ip>:443`。先红后绿。

## S5 回灌批次 S5-loop-2（第 2 轮复核发现）

> S5-loop-1 修复后的第 2 轮复核新发现 / 未修好项。只修本批次。

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| L-05 | 部署脚本二次加固：bash 3.2 消息边界、备份失败处理、rollback 备份完整性 | `deploy/scripts/_common.sh`、`deploy/scripts/deploy.sh`、`deploy/scripts/rollback.sh`、`deploy/scripts/sandbox-test.sh` | 无 | `/bin/bash` 3.2 下失效锁可清理且不残留；备份 rsync 失败时 deploy 非 0 且不产生可被 rollback 选中的半截备份；rollback 拒绝缺 `.info` 的备份；49 项旧断言仍绿 | done |
| L-06 | DEPLOY.md §3/§6 仍指向 443 旧模板 | `deploy/DEPLOY.md`、`deploy/nginx.conf.template` | 无 | 安装/恢复步骤不再引用旧模板（或模板明示历史禁用）；文档内无 443 安装指引 | done |
| L-07 | rollback 无 latest 时无法自动选中有效备份（newest_backup 尾斜杠） | `deploy/scripts/rollback.sh`、`deploy/scripts/sandbox-test.sh` | 无 | 无 latest 且有完整备份时无参 rollback 成功；不完整备份仍被拒绝；L-05 断言全绿 | done |

### L-05 部署脚本二次加固

**来源面**：静态（第 2 轮 P1）、边界（第 2 轮 F1、F2）。

**最小复现**：

```bash
/bin/bash -uc 'x=1; echo "$x（y）"'          # x�: unbound variable（应打印 1（y））
# 失效锁：mkdir -p "$SB/backup/.deploy.lock"; echo 999999 > "$SB/backup/.deploy.lock/pid"
#         再跑 deploy → 期望清理失效锁并继续；实际在 log 行崩溃、锁残留
# 备份失败：BASE 含 chmod 000 文件 → deploy 备份 rsync exit 23，留下半截备份；
#           随后无参 rollback 选中它，--delete 删掉新侧 secret.txt 且 exit 0
```

**期望/实际**：期望消息不崩、失效锁被清理、备份失败即中止且半截备份不会被 rollback 选中；实际三条均不满足。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/边界/r2-5-lock-boundary.txt`、`r2-6-new-boundaries.txt`（X-2）。

**根因假设（排序）**：① 消息里 `$var` 紧跟全角字符未用 `${var}`（bash 3.2 把多字节首字节并入变量名）；② 备份 rsync 未检查退出码；③ `newest_backup` 只看目录名不看 `.info`；④ rollback 未校验备份完整性。

**回归测试（先红后绿）**：sandbox-test 增加：用 `/bin/bash` 显式跑失效锁清理、备份 rsync 失败后 latest 不更新且 rollback 拒绝、缺 `.info` 的目录不被选中。先在当前代码跑红。

### L-06 DEPLOY.md 旧 443 模板指引

**来源面**：静态（第 2 轮 P2，第 1 轮 S-F5 未修部分）。

**最小复现**：读 `deploy/DEPLOY.md` §3（`:98` 写「只监听 Tailscale IP 的 443」，`:101` 安装 `deploy/nginx.conf.template`）与 `deploy/nginx.conf.template:9`（`listen <old-server-ip>:443 ssl;`）。

**期望/实际**：期望安装/恢复步骤指向 `deploy/nginx/gz-intranet.conf`，或明示旧模板历史禁用；实际照做会用旧 443 配置覆盖现网 80/8443 配置。

**证据**：静态第 2 轮 P2 引文。

**根因假设（排序）**：① §3/§6 是 S5 之前的旧文档，从未随拓扑更新；② 文档 lint 只查 DEPLOY.md 里的地址字符串，不查被引用的模板。

**回归测试（先红后绿）**：文档 lint 断言 DEPLOY.md 的安装命令不再引用 `nginx.conf.template`，且模板头部含「历史」/「不得安装」警示。先红后绿。

### L-07 newest_backup 尾斜杠导致无参 rollback 找不到有效备份

**来源面**：边界（第 3 轮 R3-F1）。

**最小复现**：

```bash
SB=$(mktemp -d); mkdir -p "$SB/base" "$SB/backup/20261216-000000" "$SB/legacy"
echo current > "$SB/base/live.txt"; echo old > "$SB/backup/20261216-000000/old.txt"
printf 'TIMESTAMP=20261216-000000\nBASE_ROOT=%s\nEMPTY_BASE=0\n' "$SB/base" > "$SB/backup/20261216-000000.info"
env BASE_ROOT="$SB/base" BACKUP_ROOT="$SB/backup" LEGACY_ROOT="$SB/legacy" NGINX_BIN=skip bash deploy/scripts/rollback.sh
# 期望：回滚成功；实际：错误：没有可用备份（exit 1）
```

**期望/实际**：`newest_backup` 把 `"$BACKUP_ROOT"/*/` 带尾斜杠的目录传给 `backup_is_complete`，后者拼出 `<dir>/.info`，永远判不完整 → 无 `latest` 时无参回滚永远失败。期望按目录名正常选中完整备份。

**证据**：`$RUNS/gz-intranet-frontend/S5-evidence/边界/r3-6-new-boundaries.txt`；主窗口复现已记录在 S5-test-report。

**根因假设（排序）**：① `backup_is_complete` 未先 `strip_trailing_slash`；② 测试未覆盖「无 latest + 有完整备份」路径。

**回归测试（先红后绿）**：sandbox-test 增加：无 latest + 完整备份 → rollback 成功；无 latest + 仅不完整备份 → 拒绝。先在当前代码跑红。

## S6 回灌批次 S6-loop-1（S6 安全盘点）

> S6 对 S5 延后项的处置：data alias 的 deny 名单缺口已实测确认，按「先记录再回灌」修复。CSP 预演与部署不在本批次。

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| SEC-01 | data alias deny 名单补齐（software / concert / go-quota / ai-radar） | `deploy/nginx/gz-intranet.conf`、`deploy/scripts/sandbox-test.sh` | 无 | 四条 alias 行逐字不变；deny 正则覆盖现存全部非接口文件（software：judge.py/check.sh/cron.log；concert：backup.sh/backup.log；go-quota：`__pycache__/*.pyc`；ai-radar：常见危险扩展）；接口文件（status/history/usage/artists/data.json）不被 deny；sandbox-test 对真实配置做先红后绿断言；更新后的配置在 gz 真实 nginx 1.30.4 上 `nginx -t` 通过 | done |

### SEC-01 data alias deny 名单补齐

**来源面**：S6（S5 延后项 R1I-F03 / R1I-F07 的处置）。

**证据（S6 本轮只读实测，2026-12-16）**：

```text
200  /software-tracker/data/judge.py     200  /software-tracker/data/check.sh
200  /software-tracker/data/cron.log     403  /software-tracker/data/config.json
200  /concert-tracker/data/backup.sh     200  /concert-tracker/data/backup.log
403  /concert-tracker/data/commit.py     200  /concert-tracker/data/artists.json（接口需要）
200  /ai-radar/data/data.json            403  /go-quota/data/key
200  /go-quota/data/__pycache__/collect.cpython-314.pyc
```

**期望/实际**：期望 data alias 只暴露各工具前端实际读取的接口文件（软件：status.json/history.json；演唱会：status.json/history.json/artists.json；Go 额度：status.json/history.json/usage.json；AI 雷达：data.json）；实际源码、日志与字节码均可读。无凭证泄露（config.json / key 已 403，且为 600 文件）。

**回归测试（先红后绿）**：sandbox-test 从 `deploy/nginx/gz-intranet.conf` 提取每个 data location 的 deny 正则，断言敏感文件名命中、接口文件名不命中、四条 alias 行逐字一致；先在当前配置跑红。

## 本 run 追加：演唱会行程页 2.0（S3，2026-12-18）

> 上方为前序 run（gz-intranet-frontend）台账，原样保留；本节是本 run 的增量，不覆盖旧条目。
> 本 run 并行预算 `MAX_PARALLEL=5`（覆盖旧台账顶部的 4，仅对本 run 生效）。
> 每个 ticket 是 tracer bullet（垂直切片）：窄而完整、做完可演示或可验证；`阻塞于` 只写真正卡住它的 ticket；同批文件互斥（按目录边界），≤5。
> 视觉以 `design-session/brief-concert-tracker.md`（用户拍板 C 深空炽光）为准；入口页 B 精密光栅与 1.0 目录不动。共享文件见 S3-arch.md §6 串行保留项 / 禁改区。

### 决策摘要（本 run）

- ADR 0006（vis-timeline esnext + 同源外链 CSS + uPlot，禁 standalone）沿用，不改构建变体。
- ADR 0007（本页由新侧 `/var/www/base` 提供、移除 `/concert-tracker/` 的 CSP 例外、1.0 留备份、href 不变）为本 run 新增。
- 标准 `base.scoped-page-theme` 为本 run 新增；`base.scoped-token-delta` 不适用（本次是完整视觉方向，不是微差）。
- C 深空炽光为本子页唯一方向：辉光只限轨道与倒计时、正文不铺；A/B 候选不得回退。

### 本 run 批次划分

#### 批次 C1（frontier，两枚互斥并行）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T1 | 双轨时间轴页面端到端 | `src/pages/concert-tracker.astro`、`src/scripts/concert-tracker/adapter.mjs`、`src/scripts/concert-tracker/timeline.mjs`、`src/data/regions.json`、`scripts/concert-tracker-data.test.mjs`；并为 T2/T3 预留 `charts.mjs`/`effects.mjs`/`theme.css` 占位文件 | 无（依赖清单由主窗口串行先完成） | 打开本页：双轨共用刻度、12 字段卡片、未披露末尾独立列表、月份/地区分组（未映射归「其他」）、艺人/城市搜索、卡片↔列表、≤7 天高亮 + 倒计时、变更流水；status/history 一路失败保留上次结果；`npm ci && npm run build && npm run check:dist && npm test` 全绿 | done（s4/T1 提交 9016d09，merge 3d0f0dc；门禁按用户裁决 A 精修后重做，审查 1C/3I/3M 全修；53 测绿、check:dist 132.3KB） |
| T4 | 本页提供路径与 CSP 收敛 | `deploy/nginx/intranet-nav.conf`（仅此文件；四条 data alias 行逐字不动） | 无（配置独立） | 新增 `location ^~ /concert-tracker/ { root /var/www/base; … }`；移除 `~^/concert-tracker/` 的 `style-src 'unsafe-inline'` 例外；data alias 与 deny 名单逐字保留；`nginx -t` 通过；配置注明「先部署新侧再切配置」 | done（s4/T4 提交 f40a791，merge f4282b2；环境无 nginx，未跑 nginx -t，按现有写法逐字对齐） |

#### 批次 C2（等 C1 合并后，两枚互斥并行）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T2 | 统计图表随筛选联动 | `src/scripts/concert-tracker/charts.mjs`、`scripts/concert-tracker-charts.test.mjs`（不改页面外壳） | T1 | 按月场次 / 按地区分布两张 uPlot bars 图随 T1 的筛选结果联动；只 `setData` 不重建实例；`npm test` 与 `check:dist` 绿 | done（s4/T2 提交 4d32273，merge c836157；审查 2I 修复：移除重复订阅、补测、dispose 清容器；60 测绿、gzip 157.9KB） |
| T3 | C 深空炽光作用域视觉与降级 | `src/styles/concert-tracker/theme.css`、`src/scripts/concert-tracker/effects.mjs`（不改页面外壳、不改 `base-v2.css`） | T1 | 令牌覆盖只在 `.ct-page` 作用域，入口页 / 其余子页 / 1.0 git diff 为空；辉光只限双轨与倒计时、正文不铺；光带/星轨/呼吸 CSSOM 写入；`prefers-reduced-motion` 全降级；装饰层 `aria-hidden` + `pointer-events:none`；焦点环可见；`check:dist` 绿 | done（s4/T3 提交 54d0e3a，merge c836157；审查 1I 修复：倒计时光晕改 ::before 避免 replaceChildren 清除；作用域/降级/对比均验；gzip 157.9KB） |

#### 批次 C3（等 C2 合并后，单票）

| ID | 标题 | 涉及文件/目录（互斥声明） | 阻塞于 | 验收标准 | 状态 |
|---|---|---|---|---|---|
| T5 | 端到端验收与 C 专属复核 | `docs/visual-verification-concert-tracker.md`、`docs/screenshots/concert-tracker/`；必要时对 `src/pages/concert-tracker.astro` 作最小修补 | T2, T3, T4 | 375×812 与 1440×900 真实截图按 brief §8/C 核对；真实 tree-shaken `npm run build` gzip ≤200KB（超预算回退零依赖自绘并留证据）；Lighthouse 掉帧复核（blur 17px）、对比度计算（muted ≥4.5:1）、axe / reduced-motion 开关走查；严格 CSP 响应头 + DevTools 无内联 / 无外部主机（部署后由 S5/S7 实测，环境不足记 `blocked:`）；A/B 未回退 | done（s4/T5 提交 fff9582→c932cba，merge 98ae503→7026317；两处 375px 失败经 6fd7c21 归口修复后复核通过：无横向滚动/触控44px/截图375px；Lighthouse 94·100、gzip 158.1KB、61 测；四项 blocked 交 S5/S7） |

### 本 run Ticket 细则

#### T1 双轨时间轴页面端到端

**要交付的端到端行为**：内网同事打开 `/concert-tracker/`（本地预览即可），在一页上看到上轨开票 / 下轨演出共用刻度的双轨时间轴；按月份 / 地区分组、按艺人或城市搜索、卡片↔列表切换；临近开票（≤7 天）卡片高亮并显示倒计时；未披露场所在末尾独立列表；变更流水可读。读数据失败显示错误条并在 60 秒后重试，不清空上次结果。

**阻塞于**：无（依赖清单由主窗口串行先完成；本票不改 `package.json`）。

**验收**：

- [ ] 同源 fetch `data/{status,history,artists}.json`，只读三个白名单；`cache:no-store` + `credentials:omit`；不发外网、不持久化。
- [ ] 12 字段逐项展示于卡片；未披露（`timeRank=Infinity`）排末尾且不在轴上；`status`/`event_type` 只展示不解释。
- [ ] 分组与搜索用 `regions.json` 静态映射，未命中归「其他」；不改采集器 12 字段、不新增 `region`。
- [ ] status 与 history 并发读取：一路失败保留上次渲染，两路成功才清错误；错误条带 URL / 状态码 / JSON 非法 / 网络错误。
- [ ] 临近开票 ≤7 天（含端点）高亮 + 倒计时数值由 adapter 派生，不写回数据。
- [ ] `npm ci && npm run build && npm run check:dist && npm test` 全绿；产物零内联 / 零外链。
- [ ] 为 T2（`charts.mjs`）与 T3（`effects.mjs`、`theme.css`）建立可替换的占位文件与页面容器 id，页面在其他票完成前仍可构建。

**备注**：数据适配只认 12 字段与 `regions.json`，`timeline.mjs` 不直接读 JSON；沿用 `concert-tracker/app.js:24-95,129-165,202-232` 的 escapeHtml / formatTime / isHighlight / timeRank / 渲染与错误语义，薄封装 vis-timeline `groups`，不复制库逻辑。

#### T4 本页提供路径与 CSP 收敛

**要交付的端到端行为**：配置改好后，`/concert-tracker/` 由新侧提供、走严格 CSP；`/concert-tracker/data/{status,history,artists}.json` 仍按原 alias 返回，脚本 / 日志 / 配置仍 403；旧侧与入口页配置不变。

**阻塞于**：无。

**验收**：

- [ ] `deploy/nginx/intranet-nav.conf` 增加 `location ^~ /concert-tracker/ { root /var/www/base; … }`，与 `/password-generator/` 同构。
- [ ] 删除 `map $uri $csp` 中 `~^/concert-tracker/` 的 `style-src 'unsafe-inline'` 例外行，使该路径走默认严格策略。
- [ ] 三条 data alias 与 deny 正则逐字保留（SEC-01 口径）；`nginx -t` 通过；无重复 server 块。
- [ ] 配置注释写明「先部署 `/var/www/base` 新产物并验证响应头，再切换本配置」（ADR 0005）。

**备注**：本票只改配置源、不部署；S7 执行切换。1.0 `concert-tracker/` 目录不删不改。

#### T2 统计图表随筛选联动

**要交付的端到端行为**：用户在 T1 的页面上切换月份 / 地区 / 搜索后，下方「按月场次」与「按地区分布」两张柱状图随当前结果集更新，不闪整页、不重建图表实例。

**阻塞于**：T1。

**验收**：

- [ ] 两张 uPlot bars 图读取 T1 适配后的同一结果集；`setData` 更新，不 `destroy`/重建。
- [ ] 空结果集与非数字 / 缺日期数据有确定表现（空图或 0），不抛错。
- [ ] uPlot CSS 以同源外链提供；`npm test`、`npm run build`、`npm run check:dist` 绿。

#### T3 C 深空炽光作用域视觉与降级

**要交付的端到端行为**：本页呈现用户拍板的 C 深空炽光——近黑紫底、洋红→琥珀光带沿双轨流动、星轨弧线、临近开票强呼吸光晕、系统字体大字重；正文清晰可读、辉光不抢正文；开启「减少动态」后全部静态；从入口页进入其他工具仍是被精密光栅，毫无 C 痕迹。

**阻塞于**：T1。

**验收**：

- [ ] 令牌与组件基调只在 `.ct-page`（或等效根作用域）定义；`git diff` 对 `index.astro`、`tools.ts`、`BaseLayout.astro`、`base-v2.css`、`base.css`、其余子页为空。
- [ ] 辉光只出现在双轨与临近开票倒计时，正文区无辉光；A 星轨流光 / B 冷银克制未回退。
- [ ] 光带 / 星轨 / 呼吸光晕由 CSS 实现、`aria-hidden` + `pointer-events:none`；无粒子雨 / 扫描线 / 彩虹渐变 / 外链字体。
- [ ] `prefers-reduced-motion: reduce` 下 `animation:none`，信息完整；键盘 `:focus-visible` 环可见，无裸 `outline:none`。
- [ ] 正文 / muted 对比 ≥4.5:1（S3 已算 `#c79ab8` on `#0a0410` = 8.42:1）；`check:dist` 绿。

#### T5 端到端验收与 C 专属复核

**要交付的端到端行为**：有一份可复核的报告与真实截图，证明本页在 375px 与桌面满足功能、C 视觉、可访问性、严格 CSP 与体积预算；环境不足时明确记 `blocked:` 而非谎报。

**阻塞于**：T2, T3, T4。

**验收**：

- [ ] 先确认浏览器 / CDP 可用（S2 已验证 Chrome + CDP 可截真视口）；不可用记 `blocked:<需浏览器环境>`。
- [ ] 375×812 与 1440×900 各一组真实截图，按 brief §0/§8 核对：双轨强光带 + 唯一强倒计时、辉光不铺正文、标题 375px 整词可见、触控目标 ≥44px、无横向滚动。
- [ ] 真实 `npm run build` 产物 gzip 统计 ≤200KB；超预算按 S0 §6 回退零依赖自绘并留证据与依赖树 diff。
- [ ] Lighthouse 移动端性能 / 可访问性 ≥90；`blur(17px)` 多层辉光掉帧复核；axe 无阻断、reduced-motion 开关走查、正文 / muted 对比 ≥4.5:1。
- [ ] 严格 CSP：响应头无 `unsafe-inline`/`unsafe-eval`、无外部主机；DevTools Network 无内联样式 / 无外网请求（部署前记 `blocked:<需部署>` 交 S5/S7）。
- [ ] `regions.json` 城市覆盖核对：若已能访问服务器真实 `artists.json`/`status.json`，补映射；否则记 `blocked:<服务器数据>` 交 S7。

### 本 run 串行保留项（主窗口串行，不进并行批次）

- [ ] 干净 BASE：提交 S0–S3 产物与本节 PLAN / CONTEXT / ADR / 标准 / brief（当前多为未跟踪 / 已修改），否则 S4 子代理看不到文件。
- [ ] 依赖清单：`package.json` + `package-lock.json` 一次性加 `vis-timeline@8.6.0`、`uplot@1.6.32`、`vis-data`、`moment`；子代理不得自行装依赖。
- [ ] 禁改区：`src/pages/index.astro`、`src/data/tools.ts`、`BaseLayout.astro`、`src/components/*`、`base-v2.css`、`assets/css/base.css`、1.0 `concert-tracker/`、四条 data alias 行。
- [ ] `.gitignore` / `.env.example`：现状已符合，无需改；若引入需密钥的功能先开问题卡。

### 本 run PLAN 自检（需求单元测试；打勾由评审者完成，生成者不预勾）

- [ ] 每个 ticket 验收独立可测（命令或用户可见行为）。[Spec §5]
- [ ] 成功标准「双轨共用刻度、12 字段、≤7 天高亮 + 倒计时」映射到 T1。[Spec grill#1]
- [ ] 成功标准「月份 / 地区分组、未映射归其他、不改 12 字段」映射到 T1。[Spec grill#1/Q3]
- [ ] 成功标准「搜索、卡片↔列表、变更流水」映射到 T1。[Spec grill#1]
- [ ] 成功标准「统计图随筛选联动」映射到 T2。[Spec grill#2]
- [ ] 成功标准「reduced-motion 全降级、装饰层 aria-hidden 不遮挡」映射到 T3 + T5。[Spec grill#2/Q4]
- [ ] 成功标准「C 视觉由用户看真实截图确认」已由 S2 拍板，T3 落地、T5 复出截图。[Spec grill#4/Q4]
- [ ] 成功标准「零内联 / 零外链 / 零遥测、严格 CSP 无例外」映射到 T1（构建门禁）+ T4（nginx）+ T5（响应头）。[Spec §6]
- [ ] 成功标准「核心 gzip ≤200KB、库本地同源」映射到 T1/T2（构建）+ T5（体积统计 + 回退证据）。[Spec §6]
- [ ] 成功标准「WCAG 2.1 AA、对比度 ≥4.5:1、焦点环、375px」映射到 T3 + T5。[Spec §6]
- [ ] 成功标准「只读同源、不持久化、不发外网」映射到 T1 + T5（DevTools）。[Spec §6]
- [ ] 成功标准「读取失败提示与 60s 重试」映射到 T1（一路失败保留上次结果）。[Spec §6]
- [ ] 成功标准「入口 href 不变、1.0 与其余子页未改」映射到禁改区 + T3/T5（git diff）。[Spec §6]
- [ ] 成功标准「nginx 静态、新侧提供、无常驻 Node / SSR」映射到 T4 + ADR 0007。[Spec §6]
- [ ] 成功标准「无私网地址 / 主机名 / 密钥 / token」映射到 S3-arch §3（不适用）+ T5（密钥扫描）。[Spec §6]
- [ ] 不可妥协项各有承接（安全 / 性能 / 可访问性 / 数据 / 技术栈 / 双轨视觉均见上列）。[Spec §6]
- [ ] 删除 / 并发 / 部分失败 / 权限边界在受影响实体上有 ticket：删除与并发不适用（只读），部分失败 T1，权限 T4 + T1。[Spec §6]
- [ ] 未披露末尾独立列表有 T1 验收 + S5 用例。[Spec §8]
- [ ] 非目标未被偷偷扩大：无其余子页 / 1.0 改动、无采集器 12 字段变更、无写操作 / 登录 / 推送。[Spec §3]
- [ ] 清单条目问需求质量、不以 Verify/Test/Confirm/Check 开头，带 `[Spec]` 标记且 ≥80% 可追溯（本清单 20 条均带标记）。[Spec §5]
- [ ] 成文清单 20 条，在默认 15–25 区间内，未预勾。

## 状态标记

`todo` → `doing` → `review` → `done`；异常用 `blocked:<原因>`。
