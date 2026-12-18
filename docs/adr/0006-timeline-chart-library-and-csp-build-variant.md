# 0006 演唱会行程页时间轴与图表库选型，以及 CSP 兼容的构建变体

- 状态：已确认（S1 选型；S0 grill 第 2 轮 Q1/Q2 已锁定功能集合与「本地打包同源、不走 CDN」）
- 日期：2026-12-18
- 关联：S0 立项书 §6 绑定约束；ADR 0002（严格 CSP 逐路径，无 `unsafe-inline`）、ADR 0003（双根拓扑）、ADR 0005（CSP 响应头 + 同源外部文件）；CONTEXT 边界 4/13/15；`S1-research.md` §5–§7

## 背景

演唱会行程页 2.0 要在一条双轨时间轴（上轨开票、下轨演出，共用时间刻度）上承载演出与开票，并提供按月份/地区分组、搜索、临近开票倒计时、卡片↔列表、两张随筛选联动的统计图与变更流水。部署形态是 Astro 静态 MPA + nginx 静态文件，该路径严格 CSP、零内联、零外链、核心资源 gzip <= 200KB、不改采集器 12 字段。S0 已把 `vis-timeline` + `uPlot` 本地打包同源定为不可静默改写的 `adopt` 约束，但**未指定构建变体**；这一选择决定 CSP 是否可接受，且日后更换成本高，需要单独立档。

## 决策

- 时间轴采用 `vis-timeline@8.6.0` 的 **esnext build**（由 bundler 拉入 `vis-data` + `moment` 及仅 zh-cn locale），图表采用 `uplot@1.6.32` 的 iife/esm build；两者均 npm 本地打包同源发布到 `dist/`，不走 CDN。
- 两份 CSS（`vis-timeline-graph2d.min.css`、`uPlot.min.css`）以**同源外部 `<link>`** 静态文件提供；页面不内联任何 `<style>` / `style=` / `on*=` / `javascript:`。
- **禁用 standalone build**：它运行时用 `document.createElement("style")` + `appendChild(document.createTextNode(cssText))` 注入样式，在严格 CSP `style-src 'self'` 下会被拦截，且体积最大（157994 B gzip vs esnext 62671 B gzip）。
- 双轨用 vis-timeline 的 `groups`（上轨开票、下轨演出，共用同一 `orientation.axis` 时间刻度）；未披露时间的场次不能作为轴上 item（`start` 必填），改由末尾独立「未披露」列表呈现，`timeRank=Infinity` 的既有语义沿用。
- 统计图的「按月场次 / 按地区分布」用 uPlot 的 bars path renderer + `setData`，筛选联动只更新数据，不重建库实例。
- 体积按发布产物估算 ~= 134–176KB gzip（低于 200KB，余量有限）；**必须在 S3/S4 用真实 `npm run build` 复核依赖树与 gzip**，超预算按 S0 §6 回退零依赖自绘并留证据，不改 CDN、不「纯手搓大改」。
- 地区映射继续用仓库内只读 `regions.json`（city→大区，未映射归「其他」），不在 `status.json` 新增字段；15 位关注对象城市的覆盖核对到期 S3。

## 后果

- 正面：两轨共用刻度、分组模板、统计联动均由库原生能力承担，不自造时间轴与图表内核；严格 CSP 下无运行时内联样式注入；两库维护活跃（2026-12-17 / 2026-12-16）且许可证兼容（vis-timeline 双许可含 MIT、uPlot MIT）。
- 负面：构建变体必须锁定为 esnext，CSS 需同源外链，依赖树（xss / hammerjs / moment / vis-data）须在 S3/S4 实测体积；真实浏览器 CSP 行为尚未实测（S2/S3 复核）。
- 中性：入口页与其余五个子页不受影响；1.0 `concert-tracker/` 原样保留；入口卡 `href` 不变。

## 被否决的选项

- **vis-timeline standalone build**：运行时 `<style>` 文本注入违反零内联与严格 CSP；体积最大；官方 README 也提示 standalone 有 bundle bloat 与互操作问题。
- **CDN 引入两库**：外链 + 外部主机，违反零外链与严格 CSP（CONTEXT 边界 4），且不本地同源。
- **Chart.js / ECharts / ApexCharts**：uPlot 一手 benchmark 显示 min 254KB / 1000KB / 503KB，单是图表就吃掉 gzip 预算；且无双轨共用刻度语义，属小功能装大依赖。
- **现成 SaaS / App（TrackStar / Event Radar / 开票雷达 / 本命雷達 / Songkick 等）**：外部数据抓取、账号 / 推送、常驻服务，与「同源只读静态页、不持久化、不发外网」直接冲突；只作功能参照。
- **`ZacharyQueue/show-radar` 式自托管采集 + 本机网页**：需常驻 Node / 定时抓取与外网访问，违反「不新增常驻 Node / 不发外网」，且 S0 `build` 约束明确不改现有采集器。
- **纯手搓大改 / 从零自研时间轴**：S0 §6 绑定约束禁止静默改写为自研；仅在体积 / CSP 实测不达标时允许回退零依赖自绘并留证据。
- **在 `status.json` 新增 `region` 字段**：改 12 字段数据模型与采集器，越范围；映射用静态 `regions.json` 即可。
