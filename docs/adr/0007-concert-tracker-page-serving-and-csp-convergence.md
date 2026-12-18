# 0007 演唱会行程页 2.0 的提供路径与 CSP 收敛

- 状态：已确认（S3 架构；S0 立项书 §5/§6「该路径严格 CSP 无例外」+ ADR 0003 双根拓扑 + ADR 0005 部署顺序）
- 日期：2026-12-18
- 关联：立项书 §5/§6；S2 视觉 brief（本子页 C 深空炽光）；ADR 0003（双根部署）、ADR 0005（CSP 响应头 + 同源外部文件）、ADR 0006（库选型与构建变体）；CONTEXT 边界 15/16/17；`deploy/nginx/intranet-nav.conf:23-29,69-96`

## 背景

2.0 演唱会行程页要在 `/concert-tracker/`（入口卡 `href` 不变）提供双轨时间轴 + 统计图表 + C 深空炽光视觉。现状是：旧 1.0 页面在旧侧 `/var/www/html/concert-tracker/`，含静态 `<style>`，nginx 的 `map $uri $csp` 对 `~^/concert-tracker/` 放行 `style-src 'self' 'unsafe-inline'`（`intranet-nav.conf:25`）；新侧 `/var/www/base` 目前只提供 `/`、`/_astro/`、`/password-generator/`。若 2.0 仍用旧侧 + 例外，违反立项书「该路径严格 CSP 无例外」；若只是把新页放进 `dist/` 而不改 nginx，URL 打不开。提供路径与 CSP 例外必须一起定，且日后更改成本高，故立档。

## 决策

- 新建 Astro 页 `src/pages/concert-tracker.astro`，构建到 `dist/concert-tracker/index.html`；nginx 增加 `location ^~ /concert-tracker/ { root /var/www/base; … }`，与 `password-generator` 同构，使该 URL 由新侧提供。
- **移除** `map $uri $csp` 中 `~^/concert-tracker/` 的 `style-src 'unsafe-inline'` 例外行，使该路径走默认严格 CSP（`style-src 'self'`）。样式全部同源外链（Vite 产出到 `/_astro/`）。
- `/concert-tracker/data/` 的三条 alias（status/history/artists）与 deny 名单逐字保留；页面只读这三个白名单 JSON，不改采集器 12 字段。
- 1.0 `concert-tracker/` 目录原样保留为备份、不删除不覆盖；入口卡 `href` 不变。
- 切换顺序沿用 ADR 0005：**先部署新侧产物并验证响应头，再装 nginx 配置**；S7 执行，S4 只改配置源文件不部署。

## 后果

- 正面：本页严格 CSP（零内联 / 零外链 / 零遥测）、双轨由 vis-timeline esnext + 同源 CSS 承担、图表由 uPlot 承担；与密码生成器子页的「新侧提供 + 严格 CSP」一致；1.0 与其余子页零改动。
- 负面：该 URL 从旧侧切到新侧，旧 1.0 页面不再能从该路径访问（磁盘上仍为备份）；若先切配置后部署会得到 404 窗口，故顺序不可颠倒；若曾缓存旧页需 S7 观察窗核对。
- 中性：data alias 不变，读取行为不变；无写操作、无迁移、无密钥。

## 被否决的选项

- **继续用旧侧 + `unsafe-inline` 例外**：违反立项书 §5/§6 严格 CSP 无例外，且 2.0 视觉为外链 CSS，无需例外。
- **把 2.0 页部署到旧侧 `/var/www/html/concert-tracker/`**：混合新页产物进旧根，破坏 ADR 0003 两侧物理分离与回滚边界。
- **改入口卡 `href` 到新路径**：立项书 §3/§6 明确 href 不变，违反基线。
- **删 1.0 目录**：立项书 §3 要求原样保留作备份。
