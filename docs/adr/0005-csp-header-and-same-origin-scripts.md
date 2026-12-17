# 0005 密码生成器迁移的 CSP 来源与脚本分发：nginx 响应头 + 同源外部文件

- 状态：已确认（S1 选型；S0 grill#6 用户选「新侧 Astro 页 + 移除该路径 CSP 例外」）
- 日期：2026-12-18
- 关联：ADR 0002（CSP 逐路径豁免）、ADR 0003（双根拓扑）、CONTEXT 边界 3/4/13；`S1-research.md` §7–§8

## 背景

新侧 Astro 静态 MPA 要提供 `/password-generator/`，同时该路径的历史 CSP `style-src 'unsafe-inline'` 例外必须移除。Astro 6+ 自带 `security.csp`，但它输出的是页面 `<meta http-equiv>`，dev 模式不生效，且外部脚本/样式需自定义哈希。本项目的验收要求用 `curl -sI` 在**响应头**看到严格 CSP；ADR 0002 已明确否决用 meta 替代响应头。此外，算法向量兼容要求脚本原样输出（ADR 0004），不能变成内联或被改写。

## 决策

- CSP 继续由 nginx 响应头发送：在 `map $uri $csp` 中删除 `~^/password-generator/` 的 `unsafe-inline` 例外，使该路径落到 default 严格策略（无 `unsafe-inline` / `unsafe-eval`，无外部主机）；`script-src` 不放宽。
- 新增 nginx `location` 指向新侧 `/var/www/base` 提供 `/password-generator/`；任何含 `add_header` 的 location 都必须**重复全部 server 级安全头**，避免 nginx 继承陷阱（ADR 0003 的既有教训）。
- 算法与交互脚本以**同源外部文件**提供：放进 `public/password-generator/`，由 Astro 原样复制到 `dist/`，页面用带 `src` 的 `<script>` 引用；不内联、不外链 CDN、不当作 Astro 模块打包。
- 顺序：先部署新侧产物并 `npm run build && npm run check:dist` + `curl -sI` 验证严格 CSP，再删除例外；回滚时保留例外行。
- 视觉沿用 B 精密光栅 brief，不重做审美；「一点小区别」仅限令牌内取值，S3 拆票、S4 出图由用户确认。

## 后果

- 正面：该路径与基座一样严格 CSP，CSP 例外清单缩短一项；向量实现不被打包改写；用户访问路径 `/password-generator/` 不变。
- 负面：nginx 多两条 location 配置，部署脚本须严格限定新侧路径；若删例外早于新页就绪，旧页内联样式会被拦截（故规定顺序与回滚行）。
- 中性：`tools.ts` 的 `href` 无需改动；旧 1.0 目录仍原样保留为备份。

## 被否决的选项

- **Astro `security.csp` 生成 meta CSP**：不是响应头，`curl -sI` 验收不通过；dev 模式不生效；外部脚本需自定义哈希，徒增维护面（且 ADR 0002 已有否决记录）。
- **保留该路径 `unsafe-inline` 例外**：与 S0 grill#6 用户明确选择冲突，且不利基线加固。
- **把脚本内联进 `.astro` 页面**：触发零内联门禁与 CSP 例外回退，且可能改写脚本内容破坏向量一致。
- **从 CDN 引入花密脚本（如 `cdn.shansing.net`）**：外链 + 外部主机，违反零外链与严格 CSP。
- **把新页放到旧侧 `/var/www/html`**：与 ADR 0003「两侧物理分离、部署只写新侧」冲突，误覆盖风险高。
