# PJ1 方案 C 重建后复验（axe + 375px 实际视口，2026-12-18）

> 本文件是**方案 C（按城市原值分组、图表容器横向滚动）实施并重新构建后的权威复验记录**。同目录早先的 `axe-concert-tracker-*.json` 为重建前基线，结论以本文件为准。
>
> 边界：未改业务代码、未 push/部署、未碰密钥；CDP 脚本与工具均在临时目录，只向本目录写证据。

## 1. 对象与方法

- 新产物：`dist/concert-tracker/index.html`，构建时间 **2026-12-18 13:41**（CSS 已变为 `concert-tracker.4GsfBxkJ.css`，页面文案「地区」→「城市」）。
- 本地服务：把新 `dist/` 原样拷到临时目录，加脱敏演示 JSON，用 `python3 -m http.server` 起在 127.0.0.1:4359（简单数据，2 场/2 城）与 4360（压力数据，29 场/29 城）。演示 JSON 不入库。
- axe CLI：临时目录 `@axe-core/cli@4.10.2`（axe-core 4.10.3）+ ChromeDriver 159 + Chrome 159；规则 `--tags wcag2a,wcag2aa,wcag21a,wcag21aa`，另跑一次默认全规则集。
- **375px 视口**：本次不再用无效的 `--window-size=375,812`，改用 CDP `Emulation.setDeviceMetricsOverride({width:375,height:812,deviceScaleFactor:1,mobile:true})` + `Emulation.setTouchEmulationEnabled`，截图经 `sips` 确认为 375×812 真视口。

## 2. axe 复验结果

| 状态 | 规则集 | violations | passes | incomplete | inapplicable | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| 新 dist，简单数据（2 场/2 城，两图均渲染） | WCAG 2.1 A/AA | **0** | 29 | 2 | 32 | `axe-pj1c-wcag21aa.json`、`axe-pj1c-wcag21aa-run.log` |
| 新 dist，简单数据 | 默认全规则 | **0** | 44 | 2 | 45 | `axe-pj1c-full.json`、`axe-pj1c-full-run.log` |
| 新 dist，**29 城压力数据** | WCAG 2.1 A/AA | **1** | 27 | 2 | 33 | `axe-pj1c-wcag21aa-29cities.json`、`axe-pj1c-wcag21aa-29cities-run.log` |

### 新增「按城市分布」图表的覆盖情况

简单数据下 axe 已实际渲染并审计新图表：`figure[data-ct-chart="region"] > .ct-chart-canvas` 及其 uPlot 节点出现在 `avoid-inline-spacing` 的 passes 中；`figcaption`（「按月场次」「按城市分布」）出现在 `color-contrast` 的 passes 中；`#ct-charts` 的 `aria-*` 规则均通过。**简单数据下新图表未引入新 violation。**

### 29 城压力数据下发现 1 条真实回归（必须关注）

| 字段 | 内容 |
| --- | --- |
| 规则 | `scrollable-region-focusable`（impact **serious**，tags `wcag2a,wcag211,wcag213`） |
| 节点 | `figure[data-ct-chart="region"] > .ct-chart-canvas` |
| 原因 | 城市桶增多后该容器 `scrollWidth=1044 > clientWidth=229`，成为可滚动区域，但元素本身不可聚焦、内部也无可聚焦内容 |
| axe 要求 | `focusable-content` / `focusable-element` 至少满足其一；helpUrl `https://dequeuniversity.com/rules/axe/4.10/scrollable-region-focusable` |
| 判定 | **WCAG 2.1 A（2.1.1 键盘）不通过**；仅测少量城市时不会暴露，必须用足够多的城市复现 |

建议修法（本次未改代码）：在创建 `.ct-chart-canvas` 时（或统一给两个图表容器）加 `tabindex="0"`、`role="region"`、带图表标题的 `aria-label`（如「按城市分布，内容可横向滚动」），并在 `theme.css` 给该容器补 `:focus-visible` 可见焦点环。
**修复建议已用临时 DOM 注入验证有效**：注入前该规则 1 条 violation，注入 `tabindex=0/role=region/aria-label` 后 0 violation、passes=1（`pj1c-chart-focus-fix-verification.txt`）。注入只发生在浏览器内存，产品代码未动。

其余 2 条 incomplete 与重建前一致（`.signal` 的 `aria-label` 无 role；渐变/伪元素/重叠导致的 `color-contrast` 无法自动判定），详见 `axe-findings.md`，非 PJ1C 新增。

## 3. 375×812 实际视口验证（CDP device metrics override）

### 3.1 横向滚动

| 检查 | 简单数据 | 29 城压力数据 | 判定 |
| --- | --- | --- | --- |
| `window.innerWidth` / `documentElement.clientWidth` | 375 / 375 | 375 / 375 | 视口生效 |
| `documentElement.scrollWidth` | 375 | 375 | **文档级横向滚动 = 0** |
| `.ct-chart-canvas`（按月场次） | 229 / 229，`overflow-x:auto`，未滚动 | 229 / 229，未滚动 | 正常 |
| `.ct-chart-canvas`（按城市分布） | 229 / 229，未滚动 | **scrollWidth 1044 > clientWidth 229**，`overflow-x:auto` | **内部横向滚动按设计生效，未泄漏到文档** |
| 越界元素 | 3 个 | 26 个 | 全部落在 `overflow-x:hidden` 祖先内（`.vis-panel.vis-center` / `.vis-timeline` / `#ct-timeline` / `.ct-tl-decor`），unclipped = **0** |

越界元素为 vis-timeline 的时间项/当前时间线与装饰层 `.ct-stars`（`aria-hidden=true`、`pointer-events:none`），均被裁剪，不构成页面横向滚动。29 城明细见 `pj1c-375x812-29cities-detail.json`。

### 3.2 触控目标

| 元素 | 尺寸（px） | 判定 |
| --- | --- | --- |
| `select#ct-month` | 150 × 44 | 通过 |
| `select#ct-region`（城市筛选） | 150 × 44 | 通过 |
| `input#ct-query` | 172 × 44 | 通过 |
| `button[data-view=cards]` | 55.1 × 44 | 通过 |
| `button[data-view=list]` | 55.1 × 44 | 通过 |
| `a`「来源」（简单数据 2 个，29 城数据 0 个） | 24 × 44 | 高度 44 通过；宽度 24 |

关于「来源」链接宽度：`theme.css:393-399` 明确写「来源链接命中区 ≥44px：inline-flex 只扩高度不破坏 dt/dd 两列布局」，只设 `min-height:44px`，宽度有意保持 24px。24×44 满足 WCAG 2.5.8 AA 的 24×24 下限与项目的 44px 高度阈值；**若采用 44×44 双轴严格口径，这 2 个链接属观察项**——它们是既有的 `addValue()` 生成，非 PJ1C 引入，且仅在数据含外链 `source_url` 时出现。

### 3.3 截图 / DOM 证据

| 证据 | 内容 |
| --- | --- |
| `pj1c-375x812-viewport.png` | 375×812 视口，简单数据（含城市筛选、倒计时、双轨时间轴） |
| `pj1c-375x812-dom-metrics.json` / `pj1c-375x812-detail.json` | 简单数据的滚动/触控/裁剪明细 |
| `pj1c-375x812-29cities.png` | 375×812 视口，29 城数据 |
| `pj1c-375x812-29cities-chart.png` | 滚动到 `#ct-charts` 的 375×812 视口，可见「按城市分布」容器底部横向滚动条 |
| `pj1c-375x812-29cities-full.png` | 375 宽全页截图（375×11860） |
| `pj1c-375x812-29cities-dom-metrics.json` / `pj1c-375x812-29cities-detail.json` | 29 城数据的滚动/裁剪明细 |

## 4. 复现命令（临时目录，不写 package.json）

```bash
TMP=$(mktemp -d)
REPO=/path/to/gz-intranet
mkdir -p "$TMP/site/concert-tracker/data"
cp -a "$REPO/dist/." "$TMP/site/"
# 放入脱敏演示 status/history/artists.json（29 城数据需 >=29 个不同 city 才能触发图表内部滚动）
python3 -m http.server 4360 --bind 127.0.0.1 --directory "$TMP/site" &

AXE="$TMP/axe/node_modules/.bin/axe"   # 见 README 的一次性安装命令
"$AXE" http://127.0.0.1:4360/concert-tracker/ \
  --tags wcag2a,wcag2aa,wcag21a,wcag21aa --load-delay 3500 --timeout 120 \
  --chrome-path "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --chromedriver-path "$TMP/axe/node_modules/chromedriver/lib/chromedriver/chromedriver" \
  --save axe-pj1c-wcag21aa-29cities.json

# 375px 真视口：CDP Emulation.setDeviceMetricsOverride(375x812, mobile) + 触屏模拟，
# 再 Runtime.evaluate 采集 scrollWidth / 触控目标尺寸，Page.captureScreenshot 截图。
```

## 5. 结论

- 方案 C 重建后，少量城市场景下 WCAG 2.1 A/AA 自动检查 **0 violations**；新增「按城市分布」图表未引入静态语义/对比度问题。
- **29 城真实规模下出现 1 条 WCAG 2.1 A 违规 `scrollable-region-focusable`**（图表容器可滚动但键盘不可达），需按 §2 建议修复并复验；修复方案已临时注入验证有效。
- 375px 实际视口：文档级无横向滚动；城市图表在桶数多时按设计在容器内部滚动；越界元素全部被裁剪；触控目标高度均 ≥44px。布局侧未发现方案 C 引入的问题。
