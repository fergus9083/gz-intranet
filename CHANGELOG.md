# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/).
本项目的重要变更记录在此。格式遵循 Keep a Changelog，版本号遵循 SemVer。

Version numbers are confirmed at release time (S9).
版本号在发布时（S9）确认。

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
