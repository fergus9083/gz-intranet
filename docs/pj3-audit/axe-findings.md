# axe CLI 检查结论（WCAG 2.1 AA，2026-12-18）

> **本节为重建前基线（旧 `dist`，构建于 12:52）。** 方案 C 重建后的新产物复验见 **[`pj1c-recheck.md`](pj1c-recheck.md)**：少量城市下仍 0 violations，但 29 城压力数据下新增 1 条 `scrollable-region-focusable`（WCAG 2.1 A）违规，需修复。

## 结论

对 4 个页面/产物各跑一次 `axe --tags wcag2a,wcag2aa,wcag21a,wcag21aa`，**全部 0 violations**（axe-core `4.10.3`，Chrome headless 159）。这是「自动规则无阻断」，**不等于「无障碍已全面通过」**——axe 自述只能发现约 20%–50% 的可访问性问题，且本次有 2 条 incomplete 需人工判定。

> **时效说明**：新侧结果针对检查开始时已有的 `dist/` 构建产物。检查期间并行任务正在修改 3 个源文件（PJ1 方案 C，见同目录 README），我未改动也未重建。待并行任务完成并重新构建后需重跑本检查；旧侧两页不受影响。

| 对象 | violations | passes | incomplete | inapplicable |
| --- | --- | --- | --- | --- |
| 新侧构建页 `dist/concert-tracker/index.html` + 演示数据 | 0 | 29 | 2 | 32 |
| 同上（请求 375×812，实际窗口仍 756×413） | 0 | 29 | 2 | 32 |
| 旧侧 `concert-tracker/index.html` | 0 | 8 | 0 | 53 |
| 旧侧 `concert-tracker/following.html` | 0 | 11 | 0 | 50 |

证据：同目录 4 个 `axe-*.json`（含每条规则的节点、impact、失败摘要、工具选项与时间戳）与 `axe-run-logs.txt`。

## 新侧页面的 2 条 incomplete（需人工判定，非失败、非通过）

### 1. `aria-prohibited-attr`（impact: serious）

- 节点：`p.signal`，即构建 HTML 中 `<p class="signal" aria-label="状态：在线">…</p>`。
- axe 说明：`aria-label attribute is not well supported on a p with no valid role attribute.`
- 判定：这是**真实可改进点**。`p` 无 role 时 `aria-label` 不被可靠朗读；状态文本 `ONLINE` 目前是可见文本，信息本身未丢，但中文状态「状态：在线」只存在于 `aria-label`，读屏可能读不到。
- 建议修法（本次未改产品代码）：二选一
  - 给 `<p class="signal">` 加 `role="img"`（整块按图形+替代文本朗读）；或
  - 去掉 `aria-label`，把中文状态放进可见文本或 `.sr-only`  span（例如 `<span class="sr-only">状态：</span><span>ONLINE</span>`）。
- 修后重跑同一条 axe 命令确认该条从 incomplete 消失。

### 2. `color-contrast`（impact: serious）

axe 对下列节点**无法自动算背景色**，原因是渐变、伪元素或元素重叠，并非已判定为对比度不足：

- `.ct-head > h1`（背景为渐变）
- `strong`、`#ct-countdown-info`、`.ct-countdown-*`（背景来自 `::before` 伪元素）
- `#ct-timeline-title`、vis-timeline 的 `.vis-item-content` / `.vis-inner` / 月份格（渐变或被其他元素覆盖）

判定：需人工核算。仓库已有可用的对比度账本：`README.md`「Accessibility / 可访问性」段给出正文 18.50:1、muted 5.96:1（背景）/5.79:1（面板）、accent 17.72:1，焦点环非文本 17.72:1；`docs/visual-verification-concert-tracker.md` §6 有相对亮度计算。这些数值均 ≥ WCAG AA 门槛（文本 4.5:1、非文本 3:1），但**是针对元素设计值**， axe 此处无法把渐变/伪元素与文字配对，故仍须人工复核：

- 在 DevTools 对上列节点逐个取「实际生效的前景色 + 合成后背景色」，按相对亮度公式复核 ≥4.5:1（大字 ≥3:1）；
- 特别复核 `.ct-point-highlight` 与倒计时 `::before` 叠加处、以及 375px 低亮度屏（既有记录中的观察项）；
- 记录每个节点的实测比值与截图，再决定是否要调整令牌。

## 其他说明

- `--chrome-options="--window-size=375,812"` 未生效（报告 `windowWidth=756`），所以"移动端"那次 JSON 与默认窗口结果一致，不能单独充当 375px 证明；375px 布局/触控证据仍以 `docs/visual-verification-concert-tracker.md` §4 的截图与实测为准。
- 新侧页面依赖同源 `data/{status,history,artists}.json`；本次用脱敏演示数据让卡片、倒计时、图表、时间轴、未披露、变更流水都实际渲染后再跑 axe。若线上真实数据含外链 `source_url`，会渲染 `<a target="_blank" rel="noopener">来源</a>`，本规则集下旧侧与新侧均未报 link-name / aria 相关 violation。
- 与既有结论一致：`docs/visual-verification-concert-tracker.md` §7.2 的 Lighthouse accessibility 为 100，但当时记 `blocked:<需独立 axe CLI 环境>`；本次已用独立 axe CLI 实测补齐该 blocked 项，结论为 0 violations + 上述 2 条人工复核项。
