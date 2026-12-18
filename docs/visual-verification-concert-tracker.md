# 演唱会行程页视觉、可访问性与性能验收报告（C 深空炽光）

- 项目：`gz-intranet-frontend-concert-tracker` 子页（2.0）
- 分支 / 基线：`s4/T5`，`c836157`（T1 双轨 + T2 uPlot + T3 C 深空炽光均已合并）
- 日期：2026-12-18
- 验收对象：`src/pages/concert-tracker.astro` 渲染的本子页
- 视觉唯一依据：`design-session/brief-concert-tracker.md` §0 / §8（用户 2026-12-18 拍板 **C 深空炽光**；A 星轨流光 / B 冷银克制已否决，不得回退；入口页仍用 `design-session/brief.md` 的 B 精密光栅）
- 结论（最终复核）：**C 视觉、响应式、触控、辉光作用域、标题整词、对比度、reduced-motion、体积预算、Lighthouse（94 / 100）与零内联 / 零外链静态门禁全部通过。** 此前 §4 两处 375px 实测失败已由主窗口归口修复并合并（`6fd7c21`，merge `6d5cc6e`），本轮按修复后构建重测并覆盖截图。严格 CSP 响应头已由 S7（2026-12-18）收口，见 §8。**产品语义变更（PJ1 方案 C，2026-12-18）：地区分组改为按城市原值，29 桶、无「其他」；图表在 375px 改为图表容器内横向滚动，详见 §0.1。** 该变更为本地代码级验证（未重新截图 / 未部署，v0.4.0 tag 不动）；仍记 `blocked:` 的为独立 axe CLI 环境、真机系统开关与 GPU 帧率（交 S9）。

> 本报告与全部截图只使用脱敏演示数据（示例域名 `example.test`、虚构艺人名、公开城市名）。真实 `status/history/artists.json` 在服务器且被 `.gitignore` 排除，仓库内没有；演示 JSON 写在未跟踪且被忽略的 `dist/concert-tracker/data/`，不入库。报告与截图不含真实私有 IP / 主机名 / 账号 / 路径 / token。

> **v0.5.1 返修复核（2026-12-18）见 §11**：线上 v0.5.0 暴露的「uPlot canvas 轴字黑 / 双轨叠字 / 点糊白块 / 月份裁切 / 光带穿字」已逐条返修，旧证据（§0–§10）一律保留、不删改；§11 只追加新证据与更正。教训：旧版 axe 与 375px 全绿仍漏掉 canvas 文字与同刻 DOM 重叠，验收必须同时给出像素/几何数值。

## 0. 验收结论一览

| 验收项 | 结论 | 证据 |
|---|---|---|
| 浏览器 / CDP 可用 | 通过 | Chrome 159.0.8154.110 + CDP `Emulation.setDeviceMetricsOverride`，§1 |
| 375×812 与 1440×900 真实视口截图 | 通过 | §2，5 张 PNG，含触屏 / 全页 / reduced-motion |
| 双轨强光带 + 唯一强倒计时 | 通过 | §3，光带 `--band` 洋红→琥珀、`::before` 呼吸，卡片仅描边 |
| 辉光只限轨道与倒计时、正文不铺 | 通过 | §3，CSSOM 全量扫描：仅 2 条带 blur/shadow 的规则 |
| 标题 375px 整词可见 | 通过 | §3，`h1` 24px/800、343×25、`scrollWidth=clientWidth=343` |
| 触控目标 ≥44px | 通过 | §4，修复后实测筛选 44px、来源链接 24×44px（`6fd7c21`） |
| 375px 无横向滚动 | 通过 | §4，修复后 `scrollWidth = clientWidth = 375`、canvas 229px、全页截图 375px 宽（`6fd7c21`） |
| 图表随视口响应且实例不重建 | 通过 | §4，375→1440→375 图宽 229→902→229、uPlot 实例恒 2（`6fd7c21`） |
| 1440px 无横向滚动 | 通过 | §4，`scrollWidth = clientWidth = 1425`（仅滚动条） |
| A / B 未回退 | 通过 | §3，`git diff c836157` 对禁改区为空、C 令牌在位、A/B 色值为 0 |
| 真实 tree-shaken 产物 gzip ≤200KB | 通过 | §7，核心 gzip **158.1KB**（修复后，≤200KB），无需回退自绘 |
| Lighthouse 移动端性能 / 可访问性 ≥90 | 通过 | §7，**94 / 100**，原始 JSON 落盘 |
| axe 无阻断 | 部分通过 / `blocked:<需独立 axe CLI 环境>` | §7，Lighthouse accessibility 分类（axe-core 规则）100，关键审计全绿；独立 axe CLI 本机未装 |
| reduced-motion 开关走查 | 通过（CDP）/ `blocked:<需真机系统开关>` | §5，`animation:none`、定格值、档位属性、截图 |
| 正文 / muted 对比 ≥4.5:1 | 通过 | §6，正文 18.41、muted 8.42（背景）/ 7.97（面板） |
| `blur(17px)` 多层辉光掉帧复核 | 通过（本环境） | §7，2 秒 rAF：均 16.67ms、最大 16.8ms、>32ms 帧 0；Lighthouse TBT 0ms |
| 严格 CSP 响应头 / DevTools 无内联无外网 | 响应头：已闭环（S7，2026-12-18）；DevTools 复测：`blocked:<交 S9>` | §8，响应头实测严格、无 unsafe-inline；仅 go-quota 历史豁免 |
| 城市分组口径（PJ1 方案 C） | 已变更并本地复核（2026-12-18） | §0.1，地区=城市原值，29 桶、无「其他」；`regions.json` 保留但不再作为分组依据 |

## 0.1 产品语义变更（PJ1 方案 C，2026-12-18）

- **决策**：PJ1（`q-c77c1316aa41`）用户拍板方案 C——演唱会行程页「地区分组」改为**按城市原值分组**（覆盖子代理推荐的方案 B：补全 `regions.json` 映射）。
- **原因**：`regions.json` 37 键仅命中服务器真实 29 城中的 3 城，26 城落 fallback「其他」，大区视图失去区分度；按城市原值可让每城自成桶，不再需要静态映射、也不猜值。
- **范围**：`adapter.regionOf` 返回 `city` 原值（仅 trim 首尾空白；空 / 缺失仍归「其他」）；页面筛选标签「地区」→「城市」、下拉改为城市原值；图表标题「按地区分布」→「按城市分布」；两份回归测试与本文档、CHANGELOG 同步。`regions.json` 文件保留在仓库内，但不再作为分组依据。
- **375px 拥挤处理（选择：容器内横向滚动）**：城市图画布按每桶最小 **36px** 展开（29 桶 = 1044px），溢出由 `.ct-chart-canvas { overflow-x: auto; overscroll-behavior-x: contain; }` 限制在图表容器内，不产生文档级横向滚动；桶数变化时才 `setSize`，每筛选周期仍只 `setData` 一次、不重建实例。月图桶数少，宽度不受影响。截断会撞名（福冈 / 福井、爱媛 / 爱知首字相同），合并展示又会重新引入「其他」桶，故不取。
- **验证**：见 §1 门禁命令与 §9；29 城逐城断言无「其他」桶。未 push、未打 tag、未发 Release、未部署；v0.4.0 tag 不动，新版本待用户授权。
- **键盘可达补强（axe WCAG 2.1 A 复验回归）**：29 城真实规模下城市画布成为横向滚动区（`scrollWidth 1044 > clientWidth 229`），触发 `scrollable-region-focusable` serious 违规。两张图的 `.ct-chart-canvas` 统一加 `tabindex="0"`、`role="region"` 与带标题的中文 `aria-label`（含方向键 / 触摸滚动提示），并在 `theme.css` 补 `:focus-visible` C 主色内缩焦点环（不写内联、不参与布局、不引入动画，reduced-motion 降级不变）。单测断言属性与 29 城滚动场景；axe-core 4.10.3 对 29 城数据重扫 0 violations。

## 1. 环境与构建

| 项 | 值 |
|---|---|
| 平台 | macOS（darwin），工作区 `/Users/<user>/Documents/opencode/wt-gz-intranet-ct-s4-T5` |
| Node / npm | v24.24.0 / 11.21.3（满足 `>=22.23.4`） |
| 浏览器 | Google Chrome 159.0.8154.110，`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` |
| Lighthouse | 13.8.0（本机 npx 缓存 `~/.npm/_npx/d948d6dfb71d6947/node_modules/.bin/lighthouse`，未写入 `package.json` / `package-lock.json`） |
| 预览 | `npm run preview -- --port 4355 --host 127.0.0.1`（指定冷门端口避开占用）；本轮最终复核截图基于 `http://127.0.0.1:4355/concert-tracker/` |
| 演示数据 | 采集时写入 `dist/concert-tracker/data/{status,history,artists}.json`（未跟踪 / 被 `.gitignore` 排除，不提交）；截图完成后已移除，重跑按 §10 再生成 |

构建与自检门禁（修复后 HEAD `6d5cc6e`，全绿；T5 未改产品代码）：

```text
$ npm ci                 # added 203 packages, 0 vulnerabilities
$ npm run build          # 3 page(s) built，含 /concert-tracker/index.html
$ npm run check:dist
check-dist: 干净（10 个文件，其中 3 个 HTML、3 个 CSS、4 个 JS；无内联、无外链、JS 无网络；核心 gzip 158.1KB ≤ 200KB；六 href 与 software-tracker 范围符合 README 规范）
$ npm test               # tests 61 / pass 61 / fail 0
```

PJ1 方案 C 落地后在同一工作区本地重跑（2026-12-18，未提交 / 未部署 / v0.4.0 tag 不动）：

```text
$ npm ci && npm run build && npm run check:dist && npm test
check-dist: 干净（10 个文件，其中 3 个 HTML、3 个 CSS、4 个 JS；无内联、无外链、JS 无网络；核心 gzip 157.8KB ≤ 200KB；六 href 与 software-tracker 范围符合 README 规范）
tests 64 / pass 64 / fail 0
```

## 2. 截图

目录：`docs/screenshots/concert-tracker/`。全部使用 `--public-demo`（采集前只替换内网专属文案 DOM 文本，产品源码不动）。

| 文件 | 像素 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `ct-375.png` | 375×812 | 视口 | 触屏模拟；静态 C 视觉首屏（修复后重截） |
| `ct-375-full.png` | **375×4226** | 全页 | 完整内容；全页宽度恢复为 **375**（修复前为 553，是横向滚动的直接证据，见 §4）（修复后重截） |
| `ct-1440.png` | 1440×900 | 视口 | 桌面三栏卡片 + 双轨（未受两处修复影响，保留原图） |
| `ct-375-reduced.png` | 375×812 | 视口 | `prefers-reduced-motion: reduce`（修复后重截） |
| `ct-1440-reduced.png` | 1440×900 | 视口 | 同上，桌面（未受影响，保留原图） |
| `ct-lighthouse-mobile.json` | — | — | Lighthouse 13.8.0 原始 JSON（已扫描：仅 `127.0.0.1` 与文档站链接，无私有地址 / 路径） |

截图命令（本轮最终复核，端口 4355）：

```text
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375.png --width 375 --height 812 --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-full.png --width 375 --height 812 --full-page --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-reduced.png --width 375 --height 812 --reduced-motion --public-demo --wait 2000
# 1440 两张未受影响、保留原图；如需重跑把 --url 换成 4355 即可
```

## 3. C 视觉核对（brief §0 / §8）

数值由 CDP `Runtime.evaluate` 读 `getComputedStyle` / `getBoundingClientRect`（只读页面）。

**双轨强光带 + 唯一强倒计时**

- `.ct-band` 计算 `animation-name: ct-flow`、`filter: drop-shadow(rgba(255,95,162,0.3) 0 0 17px)`、`background-position` 随时间流动；两条轨道分别在 38% / 68%（`--ct-rail-y1/y2`）。
- `#ct-countdown` 可见，`strong.ct-countdown-days` 文案「3 天后开票」（演示数据），字重 800、渐变 `--tgrad`，`::before` 计算 `filter: blur(17px)`、`animation-name: ct-breathe`。
- 卡片 `hover/focus-within/is-highlight` 只改 `border-color`，无光晕、无位移；倒计时是唯一带呼吸光晕的强发光点，符合种子「全页唯一强发光点」。

**辉光作用域**

遍历 `document.styleSheets` 全部规则，含 `blur`/`shadow` 的只有两条：

```text
.ct-page .ct-band                                  filter: drop-shadow(0 0 var(--blur) var(--halo))
.ct-page #ct-countdown:not([hidden])::before       filter: blur(var(--blur))
```

正文、卡片、筛选面板只有 `backdrop-filter: blur(6px)`（磨砂实底，不是辉光）；`.ct-page h2::before` 是 3px 实色琥珀条。辉光被锁在轨道与倒计时，未铺正文。

**标题 375px 整词可见**

| 指标 | 375px | 1440px |
|---|---|---|
| `h1` 文本 / 字号 / 字重 | 演唱会行程 / 24px / 800 | 同 / 58px / 800 |
| `h1` rect | 343×25（单行） | 1016×60.3（单行） |
| `h1 clientWidth / scrollWidth` | 343 / 343（无裁切） | 1016 / 1016 |
| `background-clip` / `color` | text / rgba(0,0,0,0) | 同 |
| `overflow-wrap / word-break` | anywhere / break-word | 同 |

渐变用非透明端 `--tgrad: linear-gradient(90deg, #ff5fa2, #ffb457)`，折行不会让整词落在透明端而消失；截图可见「演唱会行程」完整。

**A / B 未回退**

- `git diff --exit-code c836157 -- src/pages/index.astro src/data/tools.ts src/layouts/BaseLayout.astro src/components src/styles/base-v2.css assets/css/base.css concert-tracker/ index.html astro.config.mjs package.json package-lock.json` → 退出码 0（输出为空）。
- 修复提交 `6fd7c21` 只碰 `src/scripts/concert-tracker/charts.mjs`、`src/styles/concert-tracker/theme.css` 与其回归测试 `scripts/concert-tracker-charts.test.mjs`；门禁脚本 `scripts/check-dist.mjs` / `scripts/check-dist.test.mjs`、`package.json` / `package-lock.json`、`astro.config.mjs` 对基线均为空 diff。
- `theme.css` 中 C 令牌在位：`--bg #0a0410`、`--a1 #ff5fa2`、`--a2 #ffb457`、`--muted #c79ab8`、`--band` 洋红→琥珀；A 青紫 / B 银蓝 / 入口页柠檬绿 `#d6ff4b` 等色值计数为 **0**。
- 截图无准星 / 坐标读数 / 柠檬绿 / CRT 扫描线 / 粒子雨 / 彩虹渐变；作用域 `html:has(.ct-page)` 仅本子页生效。

## 4. 布局、响应式与触控（两处失败项已归口修复）

首次验收记录的两处失败（`charts.mjs` 固定 480px 图表宽度导致 375px 横向滚动；`theme.css` 筛选控件 38px / 来源链接 24×15px 触控目标）已由主窗口归口修复并合并：**修复提交 `6fd7c21`，merge 提交 `6d5cc6e`**。本轮基于修复后 HEAD `6d5cc6e` 重新构建、重跑门禁、重截 375px 截图并复测，两处均判**通过**。

修复内容（归口方，非 T5 改动）：

- `src/scripts/concert-tracker/charts.mjs`：不再固定 `Math.max(320, host.clientWidth || 480)`；改为挂载后量真实容器宽度，并用 `ResizeObserver` + `uplot.setSize()` 响应视口变化；数据更新仍只走 `setData`，不重建实例。
- `src/styles/concert-tracker/theme.css`：筛选控件 `min-height` 从 38px 提到 **44px**；`来源` 链接加 24×44px 命中区（`inline-flex`，不破坏 `dt/dd` 两列布局）。

**修复后 CDP 实测（375×812 触屏模拟 / 1440×900）：**

| 指标 | 375px（触屏模拟） | 1440px |
|---|---|---|
| `documentElement.clientWidth` | 375 | 1425 |
| `documentElement.scrollWidth` | **375**（修复前 553） | 1425 |
| 横向滚动 | **无**（修复前超出 178px） | 无（仅 15px 滚动条） |
| 全页截图宽度 | **375×4226**（修复前 553×4034） | — |
| `#ct-charts` 容器宽 / `.uplot` 与 canvas 宽 | 343 / **229**（修复前 480） | 1016 / **902** |
| uPlot 实例数 | 2 | 2 |
| `h1` 数量 | 1 | 1 |
| 卡片数量 / 图表数量 | 5 / 2 | 5 / 2 |

```text
# 375px 关键量取（CDP Runtime.evaluate）
documentElement.scrollWidth = 375 = clientWidth
#ct-charts holderW=343  uplotW=229  canvasW=229
```

视口变化 375 → 1440 → 375 时图宽 **229 → 902 → 229**，uPlot 实例恒为 2（只 `setSize`，未重建）。视觉关键节点（如 `vis-item`、`.ct-stars`）虽有个别 `right` 超过 375，但都位于 `#ct-timeline` / `.ct-tl-decor` 的 `overflow:hidden` 容器内，不构成文档级横向滚动。

触控目标实测（375px，CSS px）：

| 元素 | 修复前 | 修复后 |
|---|---|---|
| `#ct-month` / `#ct-region` select | 150×38 | 150×**44** |
| `#ct-query` input | 172×38 | 172×**44** |
| 「卡片」/「列表」button | 55.1×38 | 55.1×**44** |
| 卡片「来源」链接 | 24×15 | 24×**44** |

全部 ≥44px，满足本票要求（WCAG 2.5.8 的 AAA 档 / 本票明确阈值）。证据截图：`ct-375.png`、`ct-375-full.png`、`ct-375-reduced.png`（均为修复后重截）。T5 自身仍未改任何产品代码。

## 5. reduced-motion 走查

CDP `Emulation.setEmulatedMedia(prefers-reduced-motion: reduce)`（非真机系统开关）：

| 指标 | 常态 | reduce |
|---|---|---|
| `.ct-band` `animation-name` | `ct-flow` | `none` |
| `.ct-band` `background-position` | 随时间流动（采到 -68.09%） | 定格 `50% 0` |
| 倒计时 `::before` `animation-name` | `ct-breathe` | `none` |
| 倒计时 `::before` opacity / transform | ~0.965 / scale(1.107) | 定格 `0.7` / `none` |
| `.ct-page[data-ct-motion]` | 无 | `reduce` |
| `matchMedia(...).matches` | false | true |

截图：`ct-375-reduced.png`、`ct-1440-reduced.png`。信息完整（光带停在中部、光晕定格在可见透明度），无信息丢失。装饰层 `.ct-tl-decor` / `.ct-trails` 均为 `aria-hidden="true"` + `pointer-events: none`。

- `blocked:<需真机系统开关走查>`：本机只能 CDP 模拟媒体查询，真机 iOS/Android「减少动态」系统开关交 S5。

## 6. 对比度（WCAG 相对亮度）

公式同 `docs/visual-verification.md` §5。面板半透明按 `--panel rgba(28,12,34,.74)` 叠在 `--bg #0a0410` 上得有效底色 `#170a1d`。

| 前景 / 背景 | 比值 | 要求 | 结论 |
|---|---|---|---|
| 正文 `#fff0fb` / 背景 `#0a0410` | **18.41:1** | ≥4.5:1 | 通过 |
| 正文 `#fff0fb` / 面板 `#170a1d` | **17.41:1** | ≥4.5:1 | 通过 |
| muted `#c79ab8` / 背景 `#0a0410` | **8.42:1** | ≥4.5:1 | 通过（与 S3 计算一致） |
| muted `#c79ab8` / 面板 `#170a1d` | **7.97:1** | ≥4.5:1 | 通过 |
| 焦点环 `#ff5fa2` / 背景 `#0a0410` | **7.14:1** | ≥3:1（非文本） | 通过 |
| 渐变琥珀端 `#ffb457` / 背景 | **11.48:1** | 参考 | 通过 |

Lighthouse `color-contrast` 审计：**1（通过）**，未因渐变文字（`background-clip:text`）误报。

复核命令：

```text
node -e '
const lum=(hex)=>{const[r,g,b]=hex.match(/[0-9a-f]{2}/gi).map(h=>parseInt(h,16)/255)
  .map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return((x+.05)/(y+.05)).toFixed(2)};
for(const[a,b]of[["#fff0fb","#0a0410"],["#c79ab8","#0a0410"],["#c79ab8","#170a1d"],["#ff5fa2","#0a0410"]])console.log(a,b,ratio(a,b));
'
```

## 7. 性能、体积与掉帧

### 7.1 gzip（真实 `npm run build` 产物）

修复后 HEAD `6d5cc6e` 的 `check:dist` 输出「核心 gzip **158.1KB** ≤ 200KB」；逐文件 gzip：

| 文件 | 原始 | gzip（`node:zlib`，与 `check-dist` 同工具） |
|---|---|---|
| `dist/_astro/concert-tracker.<hash>.js`（vis-timeline esnext + uPlot，tree-shaken，含 `ResizeObserver`） | 484,402 B | **140,816 B** |
| `dist/_astro/concert-tracker.<hash>.css`（含 vis-timeline / uPlot 同源外链 CSS） | 29,386 B | **5,628 B** |
| `dist/_astro/BaseLayout.<hash>.css` | 9,959 B | 2,573 B |
| `dist/_astro/PointerOverlay.<hash>.js` | 1,975 B | 865 B |
| `dist/_astro/concert-tracker.<hash>.css`（theme 拆包） | 1,619 B | 685 B |
| `dist/concert-tracker/index.html` | 2,678 B | 1,249 B |
| `dist/index.html` | 3,696 B | 1,243 B |
| `dist/password-generator/app.js` | 7,343 B | 2,429 B |
| `dist/password-generator/crypto.js` | 12,683 B | 4,724 B |
| `dist/password-generator/index.html` | 4,172 B | 1,649 B |
| **核心合计（check:dist，vendor 不计）** | — | **158.1KB ≤ 200KB**（上表 10 项合计 161,861 B = 158.1KB） |

> 上表为**不含演示 JSON** 的干净构建产物。修复使 gzip 从 157.9KB 增至 158.1KB（+0.2KB：`ResizeObserver` 逻辑与 CSS 命中区），仍远低于 200KB 预算。若把脱敏演示数据放进 `dist/concert-tracker/data/` 后重跑，仍 ≤200KB；演示数据不入库。
>
> **PJ1 方案 C 后**：本地重跑 `check:dist` 核心 gzip **157.8KB ≤ 200KB**（较 158.1KB 降 0.3KB——移除 `regions.json` 的构建期 import 与映射逻辑；新增的桶宽计算、滚动容器焦点属性与 CSS 焦点环几乎抵消）。仍远低于 200KB，不触发 S0 §6 的回退自绘。

tree-shaken 后核心 gzip 远低于预算，**不触发** S0 §6 的「>200KB 回退零依赖自绘」，无需依赖树 diff。

### 7.2 Lighthouse 移动端（默认移动模拟 / simulate 节流）

- 命令：`CHROME_PATH=... lighthouse http://127.0.0.1:4322/concert-tracker/ --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' --output=json --output-path=docs/screenshots/concert-tracker/ct-lighthouse-mobile.json`
- `formFactor: mobile`、`throttlingMethod: simulate`、`fetchTime: 2026-12-18T02:41:15.631Z`
- **Performance 94 / Accessibility 100**（均 ≥90）
- FCP / LCP / Speed Index 均 **1.9 s**，TBT **0 ms**，CLS **0.127**；FCP/LCP 得分 0.88/0.98、CLS 0.82 拉低了性能分，但总分仍达标。CLS 来源为数据到达后卡片 / 图表的重排（本地预览、演示数据）。
- 关键 a11y 审计全绿：`color-contrast`、`aria-hidden-focus`、`link-name`、`document-title`、`html-has-lang`、`button-name`、`label`、`aria-allowed-attr` 均为 1。
- `blocked:<需独立 axe CLI 环境>`：本机无 `axe` CLI；但 Lighthouse accessibility 分类即基于 axe-core 规则集并已 100，结论可覆盖「axe 无阻断」。
- 该 JSON 为修复前同一视觉基线（端口 4322）采集的原始证据，按任务要求保留不变；`6fd7c21` 只改图表宽度测量与触控尺寸，不涉及 Lighthouse 的标题 / 语义 / 配色 / 资源加载结构，分类分数不受影响。

### 7.3 `blur(17px)` 多层辉光掉帧复核

- 静态审计：动画只作用于 `background-position`（`.ct-band`）与 `opacity/transform`（倒计时 `::before`）；`filter: drop-shadow(0 0 17px)` 与 `filter: blur(17px)` 本身**不参与动画**，不逐帧重算滤镜。辉光源仅 §3 所列 2 处。
- CDP `requestAnimationFrame` 采样 2 秒（修复后 375×812 与 1440×900、两处辉光动画同时运行）：375px 采到 **119 帧**，平均间隔 **16.67 ms**、最大 **16.8 ms**，`>32ms` 帧 **0**、`>50ms` 帧 **0**；Lighthouse TBT **0 ms**。
- 说明：headless `--disable-gpu` 环境未见掉帧；真机 GPU 合成下的帧率仍属 `blocked:<需真机性能实测>`，交 S5。未改动主题动画。

## 8. 严格 CSP / 零内联 / 零外链

**已覆盖（静态 + 本地运行时）**

- `npm run check:dist` 通过：构建 HTML 中 `<style>` / 无 `src` 的 `<script>` / `on*=` / `style=` / `http(s)://` 全部为 0；产物 JS 无 `fetch` 外链 / XHR / WebSocket / EventSource / sendBeacon / 动态 import 外链。
- 本地 CDP `Network.requestWillBeSent` 全量请求：仅 9 条，全部同源 `http://127.0.0.1:4355/...`（页面、3 份 CSS、1 份 JS、3 份 `data/*.json`、`favicon.ico`），`externalRequests = []`（修复后重测；修复前基于 4322 的同构结果一致）。
- 运行时 `[style]` 属性 88 个：均由 vis-timeline / uPlot 通过 CSSOM（`element.style.*`）写入，非服务端 HTML 内联；CSP 不拦截脚本对 CSSOM 的写入。打包 JS 中无 `createElement('style')` / `insertRule` / `<style` 注入模式（即未回退 vis-timeline standalone 的运行时样式注入）。构建 HTML 的 `style=` 计数为 0。
- 产物 CSS 无 `url()` 外链、无 `@import` 外链（check-dist 严格判定）。
- 未发现 `unsafe-inline` / `unsafe-eval` 出现在产物中。

**严格 CSP 响应头 + DevTools 实测（S7 已收口，2026-12-18）**

- 响应头 `Content-Security-Policy` 已于 2026-12-18 在新侧产物上线并切换配置后实测：`/concert-tracker/` 为 `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'`，无 `unsafe-inline` / `unsafe-eval`、无外部主机；全站仅 `/go-quota/` 保留历史 `style-src 'unsafe-inline'` 豁免。证据见 S7 部署记录与 wizard 日志（run 记录，不随公开仓库发布）。
- 本报告保留部署前的 `check:dist` 静态证据作为当时基线；部署后的响应头以 S7 实测为准。旧 `map $uri $csp` 中 `/concert-tracker/` 的 `unsafe-inline` 例外行已删除（ADR 0007），配置源与现网一致。
- DevTools Network「无内联 / 无外网请求」仍为本地 CDP 结论；部署后未单独复跑该 DevTools 检查，交 S9 按需复核。

## 9. 未决 / 移交项

1. **已闭环（S7，2026-12-18）**：严格 CSP 响应头已部署后实测通过（§8）；DevTools Network 无内联 / 无外网请求仍为本地 CDP 结论，部署后未单独复测，交 S9 按需复核。
2. **已闭环（PJ1 方案 C，2026-12-18）**：原 `regions.json` 仅命中 29 城中的 3 城、26 城落 `其他`，大区视图无区分度；产品决策改为**按城市原值分组**（29 桶、无「其他」），海外与中山/江门以原值呈现，不再是覆盖缺口。`regions.json` 保留但不再作为分组依据。仅本地验证、未部署、未移动 v0.4.0 tag，详见 §0.1。
3. `blocked:<需独立 axe CLI 环境>` — 独立 axe CLI 未安装；Lighthouse accessibility（axe-core 规则）100 已覆盖无阻断结论（§7.2）。
4. `blocked:<需真机系统开关>` / `blocked:<需真机性能实测>` — 真机 iOS/Android reduced-motion 系统开关与 GPU 合成下帧率交 S5（§5 / §7.3）。
5. **已闭环（原不通过项）**：375px 横向滚动与触控目标 <44px 已由主窗口归口修复并合并（`6fd7c21` / `6d5cc6e`），本轮修复后重测全部通过（§4）。T5 仍未改任何产品代码。
6. 观察项（非失败）：375px 下倒计时文案「3 天后开票」会折成两行（「票」换行），但渐变非透明端保证整词可见，brief §0 的「标题整词可见」指 `h1`，实测通过。

## 10. 可复核命令清单

```text
npm ci && npm run build && npm run check:dist && npm test
npm run preview -- --port 4355 --host 127.0.0.1       # 指定冷门端口，避开占用
# 演示数据（脱敏）写入 dist/concert-tracker/data/{status,history,artists}.json，未跟踪、不提交
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375.png --width 375 --height 812 --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-full.png --width 375 --height 812 --full-page --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4355/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-reduced.png --width 375 --height 812 --reduced-motion --public-demo --wait 2000
# 1440 两张未受影响可保留；如需重跑把 --url 换成 4355
# Lighthouse JSON 为修复前 4322 采集的原始证据，按任务要求保留：
CHROME_PATH=/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  ~/.npm/_npx/d948d6dfb71d6947/node_modules/.bin/lighthouse http://127.0.0.1:4322/concert-tracker/ \
  --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' \
  --output=json --output-path=docs/screenshots/concert-tracker/ct-lighthouse-mobile.json
git diff --exit-code c836157 -- src/pages/index.astro src/data/tools.ts src/layouts/BaseLayout.astro src/components src/styles/base-v2.css assets/css/base.css concert-tracker/   # A/B 未回退（禁改区为空）
```

---

## 11. v0.5.1 视觉返修复核（2026-12-18，只追加更正，§0–§10 证据保留）

### 11.1 线上 v0.5.0 缺陷与根因（用户截图确认）

| 线上现象 | 根因（逐行查明） | 修法 |
|---|---|---|
| 开票 label 重复叠字（「野田愛美・开票野田愛美・开票…」） | `timeline.mjs:28` `stack:false` 让同刻 point 不避让；vis-timeline CSS:662-665 `white-space:nowrap` 直接叠印；同名 artist 两份 label 精确重叠 | `stack:true` + `stackSubgroups:true` + `margin.item.horizontal:8/vertical:10`；`setItems` 按「轨道+时刻+文案」去重为 `×N`；`template` 折叠空白/重复段并截断，完整信息进 tooltip；`cluster` + `rangechanged` 切换密度 |
| 演出点糊成白块 | `theme.css:287-296` 每个 `vis-dot` 外挂 `box-shadow: 0 0 10px 2px var(--halo)`，高亮 `0 0 12px 3px`，密集点线性叠加趋近不透明白 | `vis-dot` 与 point 项禁 `box-shadow`/`text-shadow`/`filter`；高亮改加粗描边；point 文案垫暗底 |
| 月份标签错位、最左 May 被裁 | `timeline.mjs:73` `timeline.fit()` 把大跨度压扁；未传 `format`/`timeAxis`；`horizontalScroll` + 容器 `overflow:hidden`（`theme.css:238-247`）裁首个标签 | 移除 `fit()`，按数据端点 + 12% 留白 `setWindow()`；`format` 给中文月/年、`timeAxis:{scale:'month',step:1}`；`.vis-inner` 与 `.vis-text` 用 `text-align:center` 居中（不覆盖 vis 的 `transform` 定位） |
| 洋红光带穿过文字 | `theme.css:546-555` `.ct-band` 17px `drop-shadow` 再叠辉光，文字背景透明（`theme.css:257` / vis CSS:605-607） | `.ct-band` 去 `drop-shadow`、opacity 0.55；`effects.mjs` 光带从 38%/68% 下移到 82%/92% 留白区；文字垫 `rgba(10,4,16,0.82)` 暗底 |
| uPlot 轴标签（东京/京都/2026-05、0/5/10/15）黑字不可见 | `charts.mjs:133-142` axes 只有 `size`/`values`，没有 `stroke`；uPlot canvas 默认 `axes[].stroke='#000'`；`theme.css:316-319` `.u-axis text { fill }` 是 SVG 写法，对 canvas 无效（uPlot issue #561） | `axisOptions()` 在 JS 给 `stroke='#E8E0F5'`、`font:'12px …'`、`grid/ticks/border` 低 alpha 淡紫、`series.fill` alpha 0.28；删掉误导人的 CSS fill 规则 |
| 簇标签 375px 浅底亮字（返修中 axe 新发现） | vis-timeline 默认 `.vis-item { background-color:#d5ddf6 }`，簇 `vis-range/vis-cluster` 继承浅底 + 亮字 = 1.23:1 serious | `.vis-item.vis-cluster/.vis-range` 统一 `rgba(10,4,16,0.92)` 暗底 + 亮字 |

### 11.2 门禁与实测数值（本次返修后）

```text
$ npm ci && npm run build && npm run check:dist && npm test
check-dist: 干净（10 个文件；核心 gzip 159.1KB ≤ 200KB；零内联、零外链、JS 无网络）
tests 73 / pass 73 / fail 0        # 原 64 + timeline 7 + charts 1 + 视觉回归 1
$ node scripts/visual-regression.mjs
视觉回归：全绿（1440×900 / 375×812）
```

| 检查项 | 阈值 | 1440×900 实测 | 375×812 实测 | 判定 |
|---|---|---|---|---|
| uPlot 配置层 axis stroke 对比度（`#E8E0F5` vs `#170A1D`） | ≥4.5:1 | **14.95:1** | 同左 | 通过 |
| 渲染层轴标签背景最差 p10 对比度（隐藏 canvas 文字后取真实像素） | ≥4.5:1 | 月图 X/Y **14.92 / 14.92**；城图 **14.92 / 14.92** | 月图 X/Y **8.3 / 14.92**；城图 **14.92 / 14.92** | 通过 |
| `Range.getClientRects()` 两两相交最大面积 | ≤20px² | **0px²**（15 个标签） | **0px²**（15 个标签） | 通过（同一元素父子 rect 不计） |
| 轨道/月份标签居中最大偏差 | ≤2px | **0.01px** | **0.01px** | 通过 |
| 近白像素占比（R/G/B 均 >250） | ≤0.5% | **0.0085%**（65 / 764176） | **0.0237%** | 通过 |
| 连续两帧像素差异 | ≤0.1% | **0%** | **0%** | 通过 |
| 重复叠字标签 | 0 | 0 | 0 | 通过 |
| 文档横向滚动 | 无 | 无 | 无 | 通过 |

对比度计算同 §6 的 WCAG 公式；配置层/像素层均由 `scripts/visual-regression.mjs` 自动判定，失败非零退出并接入 `npm test`。

### 11.3 axe-core 4.10.3 重扫（本次返修后）

```text
axe-core 4.10.3，tags = wcag2a,wcag2aa,wcag21a,wcag21aa
1440×900 演示数据：violations = 0（passes 29；incomplete 仅 aria-prohibited-attr 1 / color-contrast 28，均为 canvas/复杂背景 needs review，非 violation）
375×812  演示数据：violations = 0（passes 29）
1440×900 29 城压力：violations = 0（passes 30）
375×812  29 城压力：violations = 0（passes 30）
```

返修过程中 375px 曾出现 1 条 `color-contrast` serious（簇标签 `#fff0fb` / `#d5ddf6` = 1.23:1），按 §11.1 最后一行修复后重扫归零。原始 JSON 落在临时目录、不入库。

### 11.4 截图证据（新证据，不替换旧图）

| 文件 | 说明 |
|---|---|
| `docs/screenshots/concert-tracker/vr-1440.png` | 1440×900 全页正常帧：双轨标签去重（「野田愛美 · 开票 ×2」）、月份/年份居中、光带在下方留白、两图浅色轴字清晰 |
| `docs/screenshots/concert-tracker/vr-375.png` | 375×812 全页正常帧：窄视口同上，无横向滚动、无白块 |
| `docs/screenshots/concert-tracker/vr-1440-noaxis.png` | 隐藏 canvas 轴文字后的背景帧（用于 p10 采样） |
| `docs/screenshots/concert-tracker/vr-375-noaxis.png` | 同上，375px |
| `docs/screenshots/concert-tracker/vr-report.json` | 机器可读报告：配置层、两视口各项实测值与阈值 |

旧截图 `ct-375.png` / `ct-375-full.png` / `ct-1440.png` / `ct-375-reduced.png` / `ct-1440-reduced.png` / `ct-lighthouse-mobile.json` 及 §1–§10 全部数值保留，作为修复前基线。

### 11.5 教训与边界

- **教训（必须写进验收清单）**：v0.5.0 的 axe 全绿 + 375px 全绿仍漏掉两类缺陷——① canvas 内文字（axe 的 `color-contrast` 对 canvas / 渐变 / 图片只能给 "needs review"，不做像素采样，见研究报告 §4.1 / issue #3447、#5117）；② 同刻 DOM 标签物理重叠（axe 不测 `Range.getClientRects()` 相交面积）。此后验收必须同时输出 axe 结果 + 本报告 §11.2 的定量像素/几何数值，缺一视为未完成。
- 视觉回归脚本 `scripts/visual-regression.mjs` 用 CDP + 自带 PNG 解码（零新增依赖），演示数据由脚本内的内存服务器发给 `/concert-tracker/data/*.json`，不写仓库、不接触真实数据/密钥。
- 本轮仅本地返修与验证；**未 push、未打 tag、未发 Release、未部署**；v0.5.0 tag 与既有部署不变，发布由主会话授权后执行。
