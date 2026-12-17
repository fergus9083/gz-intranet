# 0002 CSP：基座严格，旧路径逐条豁免

- 状态：已确认（S1 提议，S3 拆分拷问经用户确认 2026-12-16）。S8 注：其中 `/password-generator/` 的历史豁免已被 ADR 0005 取代，S7 部署后移除；本 ADR 其余条款仍有效。
- 日期：2026-12-16

## 背景

现网 CSP 为 `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'`，全站允许内联样式。2026-12-16 盘点：

- `/var/www/html` 有 3 个页面含静态 `<style>` 块（密码生成器、演唱会行程两个页面）；没有内联 `<script>`、`on*=`、`style=`、`javascript:`、外部 CDN。
- `/var/www/html/go-quota/vendor/apexcharts.min.js` 有 2 处 `createElement("style")` + `textContent` 的运行时 `<style>` 注入（本轮复核新增；静态 grep 看不到）。同库的 `element.style.foo=` / `cssText=` 属 CSSOM 写入，不被 CSP 样式指令拦截，不作为 inline。
- `/birthday/`（Flask）有 1 个内联 `onsubmit`（`account.html:24`）。
- 站点只监听内网地址，nginx 静态直出；验收要求 `curl -sI` 能看到 CSP 响应头。

## 决策

- CSP 由 **nginx 响应头**统一发送，用 `map $uri $csp` 按路径取值，避免 `add_header` 继承陷阱。
- 基座路径使用严格策略：`script-src 'self'; style-src 'self'`，无 `unsafe-inline` / `unsafe-eval`，无外部主机。
- 旧路径 `/concert-tracker/`（静态 `<style>`）与 `/go-quota/`（ApexCharts 运行时注入 `<style>`）仅放宽 `style-src 'unsafe-inline'`；`script-src` 不放宽。`/password-generator/` 曾在此列，已由 ADR 0005 移除（历史例外，S5-F02 标注）。`/ai-radar/`、`/software-tracker/` 未见 inline，但仍需 report-only 预演确认。
- `/birthday/` 单独处理：优先后续把 `onsubmit` 改成外部 JS；在此之前不得为它放宽全站 `script-src`。
- 上线前先用 `Content-Security-Policy-Report-Only` 逐工具预演，再切换强制。
- Astro 的 `security.csp` 不作为强制手段（它输出的是页面 `<meta>`，不是响应头）。

## 后果

- 正面：基座从一开始就无 inline；风险只集中在两条有记录的旧路径（`/password-generator/` 已按 ADR 0005 收口）；不破坏旧工具。
- 负面：仍有两条旧路径的临时 `unsafe-inline` 样式豁免；需要维护豁免清单与迁移计划；`/birthday/` 的 `onsubmit` 是一个已存在的兼容问题。
- 中性：nginx 头需要按 location / map 维护；部署后要 `curl -sI` 验证。
- S7 实测（2026-12-16/18）：report-only 预演后已切强制策略；`/ai-radar/`、`/software-tracker/` 零违规，两条现存旧路径豁免与基座严格策略的响应头均符合；`/password-generator/` 新页按 ADR 0005 走严格 CSP（无 `unsafe-inline`）。`/birthday/` 的 `onsubmit` 仍是已知缺陷（snippet 自带 CSP，report-only 覆盖不到）。

## 被否决的选项

- **全站保留 `unsafe-inline`**：不满足验收，也无法防止新页面重新引入 inline。
- **一次性给所有旧工具加哈希 / nonce**：静态站点没有每次请求的 nonce；逐页哈希需要每次构建重算，且旧工具不在本 run 范围，维护成本过高。
- **只用 Astro 的 meta CSP**：不是响应头，验收不通过；meta 还无法覆盖部分指令。
- **现在重写六个旧工具**：超出本 run 范围，风险过大。
