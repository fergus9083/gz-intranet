# 演唱会行程页视觉、可访问性与性能验收报告（C 深空炽光）

- 项目：`gz-intranet-frontend-concert-tracker` 子页（2.0）
- 分支 / 基线：`s4/T5`，`c836157`（T1 双轨 + T2 uPlot + T3 C 深空炽光均已合并）
- 日期：2026-12-18
- 验收对象：`src/pages/concert-tracker.astro` 渲染的本子页
- 视觉唯一依据：`design-session/brief-concert-tracker.md` §0 / §8（用户 2026-12-18 拍板 **C 深空炽光**；A 星轨流光 / B 冷银克制已否决，不得回退；入口页仍用 `design-session/brief.md` 的 B 精密光栅）
- 结论：**C 视觉、标题、辉光作用域、对比度、reduced-motion、体积预算、Lighthouse（94 / 100）与零内联 / 零外链静态门禁均通过；375px 横向滚动与触控目标 38px 两项实测不通过（根因在 T2/T3 文件，超出 T5 声明可改路径，已交主窗口）；CSP 响应头、独立 axe CLI、真机开关与服务器真实数据四项记 `blocked:`。**

> 本报告与全部截图只使用脱敏演示数据（示例域名 `example.test`、虚构艺人名、公开城市名）。真实 `status/history/artists.json` 在服务器且被 `.gitignore` 排除，仓库内没有；演示 JSON 写在未跟踪且被忽略的 `dist/concert-tracker/data/`，不入库。报告与截图不含真实私有 IP / 主机名 / 账号 / 路径 / token。

## 0. 验收结论一览

| 验收项 | 结论 | 证据 |
|---|---|---|
| 浏览器 / CDP 可用 | 通过 | Chrome 159.0.8154.110 + CDP `Emulation.setDeviceMetricsOverride`，§1 |
| 375×812 与 1440×900 真实视口截图 | 通过 | §2，5 张 PNG，含触屏 / 全页 / reduced-motion |
| 双轨强光带 + 唯一强倒计时 | 通过 | §3，光带 `--band` 洋红→琥珀、`::before` 呼吸，卡片仅描边 |
| 辉光只限轨道与倒计时、正文不铺 | 通过 | §3，CSSOM 全量扫描：仅 2 条带 blur/shadow 的规则 |
| 标题 375px 整词可见 | 通过 | §3，`h1` 24px/800、343×25、`scrollWidth=clientWidth=343` |
| 触控目标 ≥44px | **不通过** | §4，实测 38px（筛选控件）、24×15px（来源链接）；修复点在 `theme.css`，超出 T5 路径 |
| 375px 无横向滚动 | **不通过** | §4，`scrollWidth 553 > clientWidth 375`；全页截图 553px 宽；修复点在 `charts.mjs`，超出 T5 路径 |
| 1440px 无横向滚动 | 通过 | §4，`scrollWidth = clientWidth = 1425`（仅滚动条） |
| A / B 未回退 | 通过 | §3，`git diff c836157` 对禁改区为空、C 令牌在位、A/B 色值为 0 |
| 真实 tree-shaken 产物 gzip ≤200KB | 通过 | §7，核心 gzip **157.9KB**（与基线一致），无需回退自绘 |
| Lighthouse 移动端性能 / 可访问性 ≥90 | 通过 | §7，**94 / 100**，原始 JSON 落盘 |
| axe 无阻断 | 部分通过 / `blocked:<需独立 axe CLI 环境>` | §7，Lighthouse accessibility 分类（axe-core 规则）100，关键审计全绿；独立 axe CLI 本机未装 |
| reduced-motion 开关走查 | 通过（CDP）/ `blocked:<需真机系统开关>` | §5，`animation:none`、定格值、档位属性、截图 |
| 正文 / muted 对比 ≥4.5:1 | 通过 | §6，正文 18.41、muted 8.42（背景）/ 7.97（面板） |
| `blur(17px)` 多层辉光掉帧复核 | 通过（本环境） | §7，2 秒 rAF：均 16.67ms、最大 16.8ms、>32ms 帧 0；Lighthouse TBT 0ms |
| 严格 CSP 响应头 / DevTools 无内联无外网 | `blocked:<需部署，交 S5/S7>` | §8，静态门禁 + 本地 CDP 网络已覆盖，响应头须新侧切换后实测 |
| `regions.json` 城市覆盖核对 | `blocked:<服务器数据，交 S7>` | §9，本地无真实 `artists/status.json` |

## 1. 环境与构建

| 项 | 值 |
|---|---|
| 平台 | macOS（darwin），工作区 `/Users/<user>/Documents/opencode/wt-gz-intranet-ct-s4-T5` |
| Node / npm | v24.24.0 / 11.21.3（满足 `>=22.23.4`） |
| 浏览器 | Google Chrome 159.0.8154.110，`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` |
| Lighthouse | 13.8.0（本机 npx 缓存 `~/.npm/_npx/d948d6dfb71d6947/node_modules/.bin/lighthouse`，未写入 `package.json` / `package-lock.json`） |
| 预览 | `npm run preview -- --port 4321 --host 127.0.0.1`；4321 被无关进程占用，astro 自动改到 **4322**，本轮截图全部基于 `http://127.0.0.1:4322/concert-tracker/` |
| 演示数据 | 采集时写入 `dist/concert-tracker/data/{status,history,artists}.json`（未跟踪 / 被 `.gitignore` 排除，不提交）；截图完成后已移除，重跑按 §10 再生成 |

构建与自检门禁（基线绿，T5 未改产品代码）：

```text
$ npm ci                 # added 203 packages, 0 vulnerabilities
$ npm run build          # 3 page(s) built，含 /concert-tracker/index.html
$ npm run check:dist
check-dist: 干净（10 个文件，其中 3 个 HTML、3 个 CSS、4 个 JS；无内联、无外链、JS 无网络；核心 gzip 157.9KB ≤ 200KB；六 href 与 software-tracker 范围符合 README 规范）
$ npm test               # tests 60 / pass 60 / fail 0
```

## 2. 截图

目录：`docs/screenshots/concert-tracker/`。全部使用 `--public-demo`（采集前只替换内网专属文案 DOM 文本，产品源码不动）。

| 文件 | 像素 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `ct-375.png` | 375×812 | 视口 | 触屏模拟；静态 C 视觉首屏 |
| `ct-375-full.png` | **553×4034** | 全页 | 完整内容；宽度 553 而非 375 即 §4 横向滚动的直接证据 |
| `ct-1440.png` | 1440×900 | 视口 | 桌面三栏卡片 + 双轨 |
| `ct-375-reduced.png` | 375×812 | 视口 | `prefers-reduced-motion: reduce` |
| `ct-1440-reduced.png` | 1440×900 | 视口 | 同上，桌面 |
| `ct-lighthouse-mobile.json` | — | — | Lighthouse 13.8.0 原始 JSON（已扫描：仅 `127.0.0.1` 与文档站链接，无私有地址 / 路径） |

截图命令：

```text
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375.png --width 375 --height 812 --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-full.png --width 375 --height 812 --full-page --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-1440.png --width 1440 --height 900 --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-reduced.png --width 375 --height 812 --reduced-motion --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-1440-reduced.png --width 1440 --height 900 --reduced-motion --public-demo --wait 2000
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

- `git diff --exit-code c836157 -- src/pages/index.astro src/data/tools.ts src/layouts/BaseLayout.astro src/components src/styles/base-v2.css assets/css/base.css concert-tracker/ index.html astro.config.mjs package.json package-lock.json scripts/` → 退出码 0（输出为空）。
- `theme.css` 中 C 令牌在位：`--bg #0a0410`、`--a1 #ff5fa2`、`--a2 #ffb457`、`--muted #c79ab8`、`--band` 洋红→琥珀；A 青紫 / B 银蓝 / 入口页柠檬绿 `#d6ff4b` 等色值计数为 **0**。
- 截图无准星 / 坐标读数 / 柠檬绿 / CRT 扫描线 / 粒子雨 / 彩虹渐变；作用域 `html:has(.ct-page)` 仅本子页生效。

## 4. 布局、响应式与触控

| 指标 | 375px（触屏模拟） | 1440px |
|---|---|---|
| `documentElement.clientWidth` | 375 | 1425 |
| `documentElement.scrollWidth` | **553** | 1425 |
| 横向滚动 | **有**（超出 178px） | 无（仅 15px 滚动条） |
| 全页截图宽度 | **553px** | — |
| `h1` 数量 | 1 | 1 |
| 卡片数量 / 图表数量 | 5 / 2 | 5 / 2 |

**不通过①：375px 横向滚动。** 溢出元素经 CDP 定位为两张 uPlot 图：

```text
DIV.uplot.u-hz   right=553  scrollWidth=480  clientWidth=480
DIV.u-wrap       right=553  scrollWidth=480  clientWidth=480
CANVAS           right=553  scrollWidth=480  clientWidth=480
```

根因在 `src/scripts/concert-tracker/charts.mjs`：`createChart()` 里 `width: Math.max(320, host.clientWidth || 480)`，而 `host` 在 `createChart` 调用时尚未挂入 DOM（`grid` 在 `map` 之后才 append），`clientWidth` 恒为 0 → 固定取 480px；`#ct-charts:empty { display:none }` 也使初始化时拿不到容器宽度。480px > 375px 内容区 343px，产生横向滚动。修复点在 `charts.mjs`（先挂载再量宽 / 用容器宽度 / `ResizeObserver`+`setSize`），**不在 T5 声明可改路径内**，未擅自修改；交主窗口 / T2 归口处理。截图 `ct-375-full.png` 的 553px 宽度即证据。

**不通过②：触控目标 <44px。** 实测（375px，CSS px）：

| 元素 | 尺寸 |
|---|---|
| `#ct-month` / `#ct-region` select | 150×**38** |
| `#ct-query` input | 172×**38** |
| 「卡片」/「列表」button | 55.1×**38** |
| 卡片「来源」链接 | 24×**15** |

根因在 `src/styles/concert-tracker/theme.css` 的 `min-height: 38px`（筛选控件）与链接无最小命中区。修复点在 `theme.css`，**不在 T5 声明可改路径内**，未擅自修改；交主窗口 / T3 归口处理。注：WCAG 2.1 AA 的 Target Size 为 2.5.8 的 24px 级，44px 属 AAA / 本票明确要求，故按 ≥44px 判不通过。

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

`check:dist` 输出「核心 gzip 157.9KB ≤ 200KB」，与合并前基线一致；逐文件 gzip：

| 文件 | 原始 | gzip（`node:zlib`，与 `check-dist` 同工具） |
|---|---|---|
| `dist/_astro/concert-tracker.<hash>.js`（vis-timeline esnext + uPlot，tree-shaken） | 483,967 B | **140,656 B** |
| `dist/_astro/concert-tracker.<hash>.css`（含 vis-timeline / uPlot 同源外链 CSS） | 29,274 B | **5,609 B** |
| `dist/_astro/BaseLayout.<hash>.css` | 9,959 B | 2,573 B |
| `dist/_astro/PointerOverlay.<hash>.js` | 1,975 B | 865 B |
| `dist/_astro/concert-tracker.<hash>.css`（theme 拆包） | 1,619 B | 685 B |
| `dist/concert-tracker/index.html` | 2,678 B | 1,248 B |
| `dist/index.html` | 3,696 B | 1,243 B |
| `dist/password-generator/app.js` | 7,343 B | 2,429 B |
| `dist/password-generator/crypto.js` | 12,683 B | 4,724 B |
| `dist/password-generator/index.html` | 4,172 B | 1,649 B |
| **核心合计（check:dist，vendor 不计）** | — | **157.9KB ≤ 200KB**（上表 10 项合计 161,681 B = 157.9KB） |

> 上表为**不含演示 JSON** 的干净构建产物。若把脱敏演示数据放进 `dist/concert-tracker/data/` 后重跑，`check-dist` 核心 gzip 为 158.9KB，仍 ≤200KB；演示数据不入库。

tree-shaken 后核心 gzip 远低于预算，**不触发** S0 §6 的「>200KB 回退零依赖自绘」，无需依赖树 diff。

### 7.2 Lighthouse 移动端（默认移动模拟 / simulate 节流）

- 命令：`CHROME_PATH=... lighthouse http://127.0.0.1:4322/concert-tracker/ --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' --output=json --output-path=docs/screenshots/concert-tracker/ct-lighthouse-mobile.json`
- `formFactor: mobile`、`throttlingMethod: simulate`、`fetchTime: 2026-12-18T02:41:15.631Z`
- **Performance 94 / Accessibility 100**（均 ≥90）
- FCP / LCP / Speed Index 均 **1.9 s**，TBT **0 ms**，CLS **0.127**；FCP/LCP 得分 0.88/0.98、CLS 0.82 拉低了性能分，但总分仍达标。CLS 来源为数据到达后卡片 / 图表的重排（本地预览、演示数据）。
- 关键 a11y 审计全绿：`color-contrast`、`aria-hidden-focus`、`link-name`、`document-title`、`html-has-lang`、`button-name`、`label`、`aria-allowed-attr` 均为 1。
- `blocked:<需独立 axe CLI 环境>`：本机无 `axe` CLI；但 Lighthouse accessibility 分类即基于 axe-core 规则集并已 100，结论可覆盖「axe 无阻断」。

### 7.3 `blur(17px)` 多层辉光掉帧复核

- 静态审计：动画只作用于 `background-position`（`.ct-band`）与 `opacity/transform`（倒计时 `::before`）；`filter: drop-shadow(0 0 17px)` 与 `filter: blur(17px)` 本身**不参与动画**，不逐帧重算滤镜。辉光源仅 §3 所列 2 处。
- CDP `requestAnimationFrame` 采样 2 秒（1440×900、两处辉光动画同时运行）：约 120 帧，平均间隔 **16.67 ms**、最大 **16.8 ms**，`>32ms` 帧 **0**、`>50ms` 帧 **0**；Lighthouse TBT **0 ms**。
- 说明：headless `--disable-gpu` 环境未见掉帧；真机 GPU 合成下的帧率仍属 `blocked:<需真机性能实测>`，交 S5。未改动主题动画。

## 8. 严格 CSP / 零内联 / 零外链

**已覆盖（静态 + 本地运行时）**

- `npm run check:dist` 通过：构建 HTML 中 `<style>` / 无 `src` 的 `<script>` / `on*=` / `style=` / `http(s)://` 全部为 0；产物 JS 无 `fetch` 外链 / XHR / WebSocket / EventSource / sendBeacon / 动态 import 外链。
- 本地 CDP `Network.requestWillBeSent` 全量请求：仅 9 条，全部同源 `http://127.0.0.1:4322/...`（页面、3 份 CSS、1 份 JS、3 份 `data/*.json`、`favicon.ico`），`externalRequests = []`。
- 运行时 `[style]` 属性 88 个：均由 vis-timeline / uPlot 通过 CSSOM（`element.style.*`）写入，非服务端 HTML 内联；CSP 不拦截脚本对 CSSOM 的写入。打包 JS 中无 `createElement('style')` / `insertRule` / `<style` 注入模式（即未回退 vis-timeline standalone 的运行时样式注入）。构建 HTML 的 `style=` 计数为 0。
- 产物 CSS 无 `url()` 外链、无 `@import` 外链（check-dist 严格判定）。
- 未发现 `unsafe-inline` / `unsafe-eval` 出现在产物中。

**`blocked:<需部署，交 S5/S7>`：严格 CSP 响应头 + DevTools 实测**

- 响应头 `Content-Security-Policy` 是否严格（`style-src 'self'`、无 `unsafe-inline`/`unsafe-eval`、无外部主机）只能在**新侧 `/var/www/base` + 配置切换后**实测。
- 现状提示：`deploy/nginx/intranet-nav.conf` 仍把旧路径 `/concert-tracker/` 映射到 `style-src 'unsafe-inline'` 豁免（第 24 行附近），而新侧 default 策略为严格。新页必须在切换后确认继承严格策略、无豁免。S5/S7 复核命令见 `deploy/nginx/csp-report-only.md`。
- 本轮只用 `check:dist` 静态门禁作替代证据，不冒充部署后响应头实测。

## 9. 未决 / 移交项

1. `blocked:<需部署，交 S5/S7>` — 严格 CSP 响应头、DevTools Network 无内联 / 无外网请求的部署后实测（§8）。
2. `blocked:<服务器数据，交 S7>` — `regions.json` 城市覆盖核对需服务器真实 `artists.json` / `status.json`；本地只有脱敏演示数据，未对真实城市分布下结论。
3. `blocked:<需独立 axe CLI 环境>` — 独立 axe CLI 未安装；Lighthouse accessibility（axe-core 规则）100 已覆盖无阻断结论（§7.2）。
4. `blocked:<需真机系统开关>` / `blocked:<需真机性能实测>` — 真机 iOS/Android reduced-motion 系统开关与 GPU 合成下帧率交 S5（§5 / §7.3）。
5. **不通过项交主窗口**：375px 横向滚动（根因 `src/scripts/concert-tracker/charts.mjs`，§4）与触控目标 <44px（根因 `src/styles/concert-tracker/theme.css`，§4）。两处均超出 T5 声明可改路径，未擅自修改；T5 未改任何产品代码。
6. 观察项（非失败）：375px 下倒计时文案「3 天后开票」会折成两行（「票」换行），但渐变非透明端保证整词可见，brief §0 的「标题整词可见」指 `h1`，实测通过。

## 10. 可复核命令清单

```text
npm ci && npm run build && npm run check:dist && npm test
npm run preview -- --port 4321 --host 127.0.0.1       # 4321 被占用时自动改 4322
# 演示数据（脱敏）写入 dist/concert-tracker/data/{status,history,artists}.json，未跟踪、不提交
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375.png --width 375 --height 812 --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-1440.png --width 1440 --height 900 --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-full.png --width 375 --height 812 --full-page --touch --public-demo --wait 2000
node scripts/cdp-shot.mjs --url http://127.0.0.1:4322/concert-tracker/ --out docs/screenshots/concert-tracker/ct-375-reduced.png --width 375 --height 812 --reduced-motion --public-demo --wait 2000
CHROME_PATH=/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  ~/.npm/_npx/d948d6dfb71d6947/node_modules/.bin/lighthouse http://127.0.0.1:4322/concert-tracker/ \
  --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' \
  --output=json --output-path=docs/screenshots/concert-tracker/ct-lighthouse-mobile.json
git diff --exit-code c836157 -- src/pages/index.astro src/data/tools.ts src/layouts/BaseLayout.astro src/components src/styles/base-v2.css assets/css/base.css concert-tracker/   # A/B 未回退
```
