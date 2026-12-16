# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/).
本项目的重要变更记录在此。格式遵循 Keep a Changelog，版本号遵循 SemVer。

No tag exists yet; the entries below summarize the first release. The version number and tag are confirmed at release time (S9), not here.
尚无 tag；以下为首个版本的汇总。版本号与 tag 在发布时（S9）由人确认，不在此处自行写入。

## [Unreleased]

SemVer candidate: `0.1.0` (first release; to be confirmed). / SemVer 候选：`0.1.0`（首个版本，待确认）。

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
