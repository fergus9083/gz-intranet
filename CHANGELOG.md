# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/).
本项目的重要变更记录在此。格式遵循 Keep a Changelog，版本号遵循 SemVer。

Version numbers are confirmed at release time (S9).
版本号在发布时（S9）确认。

## [0.5.1] - 2026-12-18

### Fixed / 修复（线上 v0.5.0 严重视觉缺陷返修）
- **uPlot 轴标签黑字不可见**：轴/网格/刻度是 canvas 绘制，旧版 `theme.css` 的 `.u-axis text { fill }` 是 SVG 写法、对 canvas 无效（uPlot issue #561 作者原话）。现由 `charts.mjs` 的 `axisOptions()` 在 JS 配置显式给出 `axes[*].stroke='#E8E0F5'`（对面板有效底色 `#170A1D` 配置层 **14.95:1**、渲染层真实背景像素最差 p10 **14.92:1**，375px 月图 X 轴 **8.3:1**，均 ≥4.5:1），`grid/ticks/border` 用低 alpha 淡紫（0.14 / 0.30 / 0.24），`series.fill` alpha 0.28，字体显式 `12px`。**uPlot 柱状图 X/Y 轴标签（东京/京都/2026-05、0/5/10/15）恢复可读。** `src/scripts/concert-tracker/charts.mjs`、`src/styles/concert-tracker/theme.css`。
- **双轨时间轴叠字/糊成白块/标签错位**：`timeline.mjs` 从 `stack:false` 改为 `stack:true` + `stackSubgroups:true`、`margin:{axis:24,item:{horizontal:8,vertical:10}}`、`maxHeight:480`、`cluster:{maxItems:3,showStipes:true}` 与 `rangechanged` 按跨度切换密度；移除 `timeline.fit()`（大跨度被压扁），改为按数据端点加留白 `setWindow()`（最左 May 标签不再被 `overflow:hidden` 裁掉）；`format`/`timeAxis` 显式给中文月/年标签，`groupTemplate`/`template` 居中 + 空白折叠 + 重复段折叠 + 截断 + `×N` 计数，完整信息进 tooltip；`setItems` 先按「轨道+时刻+文案」去重，同名 artist 两份 label 只渲染一次（线上「野田愛美・开票野田愛美・开票…」叠印消除）。`src/scripts/concert-tracker/timeline.mjs`。
- **洋红光带穿字 / 演出点白块**：`theme.css` 移除 `vis-dot` 的 `box-shadow: 0 0 10px 2px` 与高亮 `box-shadow: 0 0 12px 3px`（高亮改用加粗描边），point 项禁 `box-shadow`/`text-shadow`/`filter` 并垫暗底；`ct-band` 去 `drop-shadow`、opacity 0.55；`effects.mjs` 把两条光带从 38%/68% 下移到 82%/92% 留白区避让文字。另修复 vis-timeline 默认 `.vis-item` 浅色 `#d5ddf6` 让簇标签在 375px 变浅底亮字（axe color-contrast 1.23:1 serious）：簇/range 统一暗底亮字。

### Added / 新增
- `scripts/visual-regression.mjs`：可判定视觉回归门禁，失败非零退出。配置层断言 uPlot `axes[*].stroke` 对比度与低 alpha；渲染层用 CDP + 自带 PNG 解码（零新增依赖）做 `Range.getClientRects()` 两两相交面积 ≤20px²、居中偏差 ≤2px、隐藏轴文字后取真实背景 p10 对比度 ≥4.5:1、近白像素 ≤0.5%、连续两帧像素差 ≤0.1%；覆盖 1440×900 / 375×812 与按月/按城市两张图。接入 `npm test`（`scripts/visual-regression.test.mjs`，无 Chrome 时跳过）。此前完全没有 timeline 单测，现补 `scripts/concert-tracker-timeline.test.mjs`（配置/去重/取窗/聚类/居中静态守卫），charts 测试补 `axes.stroke` 断言。

### Verification / 验证
- `npm ci && npm run build && npm run check:dist && npm test` 全绿：**73/73** 测试（原 64 + 新增 9 组），`check:dist` 核心 gzip **159.1KB ≤ 200KB**、零内联/零外链。视觉回归 1440/375 全绿：重叠 **0px²**、居中 **0.01px**（1440）/ **0.01px**（375）、近白 **0.0085% / 0.0237%**、帧差 **0%**、X/Y 轴 p10 **14.92/14.92**（1440）与 **8.3/14.92 + 14.92/14.92**（375）。证据：`docs/screenshots/concert-tracker/vr-{1440,375}.png`、`vr-{1440,375}-noaxis.png`、`vr-report.json`。
- axe-core **4.10.3** 对重建产物 + 演示数据重扫 `wcag2a,wcag2aa,wcag21a,wcag21aa`：**0 violations**（1440×900 与 375×812）；29 城压力数据再扫同样 **0 violations**。原始 JSON 在临时目录、不入库。
- **教训**：v0.5.0 验收虽有 axe 全绿与 375px 全绿，却漏掉了 canvas 内文字（axe 只扫 DOM 纯色背景，canvas/渐变只能 "needs review"）与同刻 DOM 标签重叠；本次起「axe + 像素/几何双轨」同时输出定量数值才算完成验收。验收详情见 `docs/visual-verification-concert-tracker.md` §11（旧证据全部保留）。
- 于 2026-12-18 发布为 v0.5.1（tag `v0.5.1`，发布 commit 见 Release）；v0.5.0 与 v0.4.0 tag 均保持不动。

## [0.5.0] - 2026-12-18

### Changed / 变更
- Concert tracker grouping is now **by raw city value** (PJ1 product decision, option C, superseding the recommended mapping option B): `adapter.regionOf` returns `city` as-is, so the server's 29 cities form 29 buckets and no `其他` fallback bucket remains for known cities. The filter label reads 「城市」 and its options are city values; `regions.json` is kept in the repo but is no longer the grouping source. 演唱会行程页「地区分组」改为**按城市原值分组**（PJ1 产品决策方案 C，覆盖推荐的补全映射方案 B）：`adapter.regionOf` 返回 `city` 原值，29 城各成一桶、已知城市不再落「其他」；筛选文案改为「城市」、下拉为城市原值；`regions.json` 保留但不再作为分组依据。
- The statistics chart 「按地区分布」 is now 「按城市分布」. At 375px the city canvas expands to a 36px-per-bucket minimum (29 buckets = 1044px) and scrolls **inside the chart container** via `.ct-chart-canvas { overflow-x: auto }`, so document-level horizontal scrolling is unchanged; the month chart keeps its container width and instances are never rebuilt. 「按地区分布」图改为「按城市分布」；375px 下城市图画布按每桶最小 36px 展开（29 桶 = 1044px），溢出只在图表容器内滚动，不产生文档级横向滚动；月图宽度不变、不重建实例。

### Rationale / 原因
- `regions.json` mapped only 3 of the 29 server cities; the other 26 collapsed into `其他`, making the region view useless. Raw city values remove the guesswork and the static mapping dependency. Reason recorded in `docs/visual-verification-concert-tracker.md` §0.1. `regions.json` 仅命中 29 城中的 3 城、26 城落「其他」，地区视图形同虚设；按城市原值不再猜值、也不再依赖静态映射，理由见验收报告 §0.1。

### Fixed / 修复
- Chart scroll containers are keyboard-reachable: both `.ct-chart-canvas` hosts now carry `tabindex="0"`, `role="region"` and a titled Chinese `aria-label` explaining arrow-key / touch scrolling; `theme.css` adds a `:focus-visible` accent ring. Fixes axe `scrollable-region-focusable` (WCAG 2.1 A, serious) at 29-city scale. 图表滚动容器键盘可达：两图 `.ct-chart-canvas` 统一加 `tabindex="0"`、`role="region"` 与带标题的中文 `aria-label`（说明方向键 / 触摸滚动），`theme.css` 补 `:focus-visible` 焦点环；修复 29 城规模下 axe `scrollable-region-focusable`（WCAG 2.1 A，serious）违规。
- Deploy locking is race-free: the lock's pid is now written to a temp file and `mv`-ed into place atomically before the lock is visible; `release_lock` only removes a lock still owned by the calling process; a single retry loop covers both contention and stale-lock takeover. Removes the intermittent non-zero exit of concurrent deploy sandbox runs (CI run `50227954221`, TOCTOU race). 部署加锁消除竞态：pid 先写临时文件再原子 `mv` 落入锁目录，`release_lock` 只删仍属于本进程的锁，单一重试循环统一覆盖占用与失效锁抢占；修复并发部署沙箱偶发非 0 退出（CI run `50227954221`，TOCTOU 竞态）。
- shellcheck 0.10.0 now reports 0 findings across all 8 shell scripts (the SC2104 `continue`-in-function error and earlier SC1007/SC2016 findings are resolved). shellcheck 0.10.0 对 8 个脚本复扫 0 findings（SC2104 函数内 `continue` 与既有 SC1007/SC2016 均已修复）。

### Verification / 验证
- `npm ci && npm run build && npm run check:dist && npm test` all green — 64/64 tests, `check:dist` core gzip **157.8KB ≤ 200KB**, 29-city assertion confirms no `其他` bucket; `bash -n` clean on all scripts, `sandbox-test.sh` 123/123 assertions, shellcheck 0.10.0 0 findings on 8 scripts. Published as v0.5.0 on 2026-12-18; the v0.4.0 tag is unchanged. 四项全绿（64/64 测试、核心 gzip 157.8KB ≤ 200KB、29 城无「其他」桶断言）；脚本 `bash -n` 通过、sandbox-test 123/123、shellcheck 8 脚本 0 findings。v0.5.0 于 2026-12-18 发布，v0.4.0 tag 不变。
- axe-core 4.10.3 re-scan of the rebuilt dist with 29-city stress data: **0 violations** for `wcag2a,wcag2aa,wcag21a,wcag21aa`; evidence in temp dir (not committed). axe-core 4.10.3 对重建产物 + 29 城压力数据重扫 WCAG 2.1 A/AA：**0 violations**；证据在临时目录、不入库。

## [0.4.0] - 2026-12-18

### Added / 新增
- Concert tracker subpage at `/concert-tracker/`: a dual-track show timeline, statistics and countdown on one page. It reads only local JSON files and uses a scoped deep-space glow theme (C). 演唱会行程页 `/concert-tracker/`：双轨演出时间轴、统计与倒计时同页呈现；只读本地 JSON，使用作用域内的深空炽光（C）主题。

### Changed / 变更
- The concert tracker path now serves strict CSP with no `unsafe-inline` exception; its legacy exception was removed. `/go-quota/` keeps its documented style exception. 演唱会行程页路径改为严格 CSP、无 `unsafe-inline` 豁免，已删除历史例外；`/go-quota/` 保留既有 style 豁免。

### Fixed / 修复
- README and the operations runbook now match the three-page build and the verified command outputs (`npm test` 61/61, `check:dist` 13 files). README 与运维手册已与三页面构建及实测命令输出对齐（`npm test` 61/61、`check:dist` 13 个文件）。
- Stale docs claiming `/concert-tracker/` still had an `unsafe-inline` exemption were corrected to match the live config. 已纠正仍称 `/concert-tracker/` 带 `unsafe-inline` 豁免的陈旧文档，使其与现网配置一致。

## [0.3.0] - 2026-12-18

### Added / 新增
- Password generator subpage: generate 4–32 character passwords locally with two verified algorithms (legacy and v2); no network request, no storage, no cookies. 密码生成器子页：本地生成 4–32 位密码，两种已逐例校验的算法（旧版与花密 v2）；不联网、不写存储、不读 cookie。
- The generator is served from the new root with strict CSP and same-origin scripts; its lime accent is a scoped token delta from the entry page. 密码生成器由新侧提供，使用严格 CSP 与同源脚本；青柠强调色为相对入口页的作用域令牌微差。

### Fixed / 修复
- Data endpoints now allow only known public files; every other path is denied. 数据接口改为只放行已知公开文件，其余一律拒绝。
- 4 moderate dependency advisories cleared with a `css-what` override (no Astro downgrade). 用 `css-what` override 消除 4 个 moderate 依赖告警（不降级 Astro）。
- The tool skeleton moved out of the build (`src/templates/`), so `dist/` has 3 files. 工具骨架移出构建（`src/templates/`），`dist/` 只剩 3 个文件。
- `concert-tracker` directory tightened to 750 with group `www-data`. `concert-tracker` 目录收紧为 750，属组 `www-data`。

## [0.2.0] - 2026-12-17

### Added / 新增
- Precision Raster entry page: tool cards with a layered pointer effect in four layers and three tiers of degradation (full / lite / off); touch devices get a static grid. 精密光栅入口页：四层指针特效与三档降级，触屏使用静态网格。
- `base.pointer-effects` standard and a CDP screenshot script for reproducible visual evidence. `base.pointer-effects` 标准与可复现的 CDP 截图脚本。

### Changed / 变更
- Entry page redesigned in the Precision Raster direction with accessibility and performance evidence. 入口页按「精密光栅」方向重做，并附无障碍与性能证据。
- README and docs rewritten for a public audience; new operations runbook `docs/operations.md`. README 与文档改为面向公众读者；新增运维手册 `docs/operations.md`。

### Fixed / 修复
- README referenced a missing screenshot and stale test/asset counts. README 引用了不存在的截图与过期数字。
- Deploy lock race, HSTS header, and check-dist edge cases carried over from the previous review. 部署锁竞态、HSTS 头与 check-dist 边界问题。

### Security / 安全
- Secret scan of tracked files and history: no credentials, databases or dumps. CI now runs the secret scan. 跟踪文件与历史密钥扫描无凭据；CI 现会运行密钥扫描。
- 4 moderate dependency advisories remain (Astro build chain, no non-breaking fix). 仍有 4 个 moderate 依赖告警（Astro 构建链，无非破坏性修复）。

## [0.1.0] - 2026-12-16

First release, MIT licensed. / 首个版本，MIT 许可证。

### Added / 新增

- Astro static multi-page base with an entry page, shared header/footer, tool grid/card and design tokens. 用 Astro 构建的静态多页基座：入口页、共享页头页脚、工具网格/卡片与设计令牌。
- Tool skeleton page as a second consumer of the shared components. 工具骨架页，作为共享组件的第二个消费者。
- Two-root deployment (new entry page in `/var/www/base`, legacy tools in `/var/www/html`) with deploy and rollback scripts plus a sandbox suite. 两侧部署（新侧 `/var/www/base`、旧侧 `/var/www/html`），带部署/回滚脚本与沙箱测试。
- nginx site config with strict CSP, security headers and documented per-path legacy exceptions. nginx 站点配置：严格 CSP、安全头与逐条记录的旧路径豁免。
- Documentation: README, ADRs, tool-card metadata standard, add-a-tool guide, data model, visual verification and deployment runbook. 文档：README、ADR、工具卡标准、接入指南、数据模型、视觉验收与部署手册。

### Changed / 变更

- The entry page is now served from `/var/www/base`; the six tools stay in `/var/www/html` and are never written by deploy or rollback. 入口页改由新侧提供；六个工具留在旧侧，部署/回滚从不写入。
- Access is HTTP on port 80 and HTTPS on port 8443; there is no listener on 443, and HTTP does not redirect. 访问为 80 的 HTTP 与 8443 的 HTTPS；443 无监听，HTTP 不跳转。
- Tool-card data now has a single source: `src/data/tools.ts`. 工具卡数据只有一个来源。

### Fixed / 修复

- Data aliases now deny scripts, logs, bytecode and other non-interface files, not just config files. 数据 alias 现在拒绝脚本、日志、字节码等非接口文件，不再只拦配置文件。
- Deploy path guards reject `..` traversal and symlinked `DIST_DIR` / `BASE_ROOT`. 部署护栏拒绝 `..` 绕过与符号链接。
- Failed rsync or nginx reload rolls the deployment back automatically; concurrent runs are serialized by a lock. rsync 或 nginx reload 失败自动回滚；并发运行由锁串行化。
- Rollback recovers when nginx validation fails and selects a complete backup. nginx 校验失败时回滚可自恢复，并会选中完整备份。
- bash 3.2 message-boundary crash and half-written backup handling. bash 3.2 消息边界崩溃与半截备份处理。

### Security / 安全

- Secret scan of tracked files and full history found no credentials, databases or dumps; no history rewrite needed. 跟踪文件与完整历史密钥扫描：无凭据、无数据库/dump，无需重写历史。
- 4 moderate dependency advisories remain (Astro build chain, no non-breaking fix); tracked for an upstream update. 仍有 4 个 moderate 依赖告警（Astro 构建链，无非破坏性修复），等待上游更新。
