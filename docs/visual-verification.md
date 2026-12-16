# T6 视觉与可访问性验收报告

- 项目：gz-intranet-frontend（入口页基座）
- 分支：`s4/T6`，基线 `48705968f2060c81f0983cd341f482e75bb429ed`
- 日期：2026-12-16
- 验收对象：`src/pages/index.astro` 渲染的入口页（T1 已合并产物）
- 结论：**视觉、键盘、对比度、性能项全部通过；六工具 href 由主窗口现网实测无 404（5×200 + 1×302，本 ticket 未独立复测，见 §7）。本环境有可用浏览器，截图与 Lighthouse 均为真实运行结果。**

> **S8 现状注记（2026-12-16）**：本报告是 T6 的历史验收证据（基线 `4870596`，分支 `s4/T6`）。之后构建产物为 2 页 3 文件（`dist/index.html`、`dist/tool-skeleton/index.html`、`dist/_astro/BaseLayout.CxSV9-f9.css`）；文中 §1 的「2 个文件」与 §6.1 的 CSS 文件名 `index.CxSV9-f9.css` 是当时的输出。`src/` 自 T2（`a58699e`）后未再改动，截图（2026-12-16）仍与当前界面一致。

## 0. 验收结论一览

| 验收项 | 结果 | 证据 |
|---|---|---|
| 浏览器 / Playwright 可用性 | ✅ 浏览器可用 | Chrome 159.0.8154.108；`npx playwright --version` = 1.66.0（未安装浏览器内核，未使用） |
| 375px / 桌面各一组截图 | ✅ 真实截图（视口 + 全页） | 375×812 视口、375×1062 全页；1440×900 视口与全页，见 §2 |
| brief §8-1 间距 8/13/21 | ✅ | 计算样式实测 §3.1 |
| brief §8-2 区块 48 / 卡内 12 | ✅ | 计算样式实测 §3.2 |
| brief §8-3 页头右下唯一琥珀徽标 | ✅ | 全页琥珀元素仅 `.signal` 一组，§3.3 |
| brief §8-4 375px 单列、无横向滚动、触控 ≥44px | ✅ | 单列 343px；scrollWidth 375 = clientWidth 375；卡片 343×97.19px，§3.4 |
| Tab 可达六卡、焦点环可见、无 `outline:none` | ✅ | CDP 合成 Tab 事件走查（非物理键盘，§4） |
| 对比度：正文 / muted ≥4.5:1（目标 ≥7:1）、焦点环 ≥3:1 | ✅ | 正文 16.45:1、muted 8.76:1、焦点环 11.50:1，§5 |
| Lighthouse 移动端性能 / 可访问性 ≥90 | ✅ 100 / 100 | Lighthouse 13.8.0，§6.2 |
| 入口页核心资源 gzip ≤200KB | ✅ 2,312 B | 逐文件实测 §6.1 |
| 六 href 不 404 | ✅ 现网主窗口实测 5×200 + `/birthday/` 302（非 404）；本 ticket 未能独立复测 | §7 |
| 产物无 `<style>` / 裸 `<script>` / `on*=` / `style=` / `javascript:` / 外链 | ✅ | `npm run check:dist` + 逐项 grep，§8 |
| `docs/screenshots/` 存在 | ✅ | 含四张真实截图、Lighthouse 原始 JSON 与 `README.md` |

## 1. 环境与构建

| 项 | 值 |
|---|---|
| 平台 | macOS（darwin），工作区 `/Users/fergus/Documents/opencode/wt-gz-T6` |
| Node / npm | v24.24.0 / 11.21.3（满足 `>=22.23.4`） |
| 浏览器 | Google Chrome 159.0.8154.108（`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`） |
| Playwright CLI | 1.66.0（`npx playwright --version`；无已安装浏览器内核，未使用） |
| Lighthouse | 13.8.0（`npx --yes lighthouse@13.8.0`，仅进 npx 缓存，未写入 `package.json` / `package-lock.json`） |
| 预览 | `npm run preview -- --port 4321 --host 127.0.0.1`（`astro preview`） |

构建门禁全部通过：

```
$ npm ci
$ npm run build
$ npm run check:dist
check-dist: 干净（2 个文件，其中 1 个 HTML、1 个 CSS；无内联、无外链）
```

## 2. 截图

| 文件 | 像素尺寸 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `docs/screenshots/entry-375.png` | 375×812 | 视口截图 | 812px 高只显示前 5 张卡（第 5 张底部约 2.4px 被裁），第 6 张在视口外 |
| `docs/screenshots/entry-375-full.png` | 375×1062 | 全页截图（CDP `captureBeyondViewport: true`） | 六张卡与页脚完整 |
| `docs/screenshots/entry-desktop.png` | 1440×900 | 视口截图 | 720px 内容区居中，两列；内容约 695px 高，全部在视口内 |
| `docs/screenshots/entry-desktop-full.png` | 1440×900 | 全页截图（同上） | 内容不超视口，与 `entry-desktop.png` 逐像素相同 |

每张 PNG 的 sha256 见 `docs/screenshots/README.md`。

生成命令（Chrome 无头模式，真实渲染）：

```
CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=375,812 --screenshot=docs/screenshots/entry-375.png http://127.0.0.1:4321/
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1440,900 --screenshot=docs/screenshots/entry-desktop.png http://127.0.0.1:4321/
```

全页截图用 CDP：`Page.getLayoutMetrics` 取 `contentSize`，再 `Page.captureScreenshot({ captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } })`。

布局数值通过 Chrome DevTools Protocol 的 `Runtime.evaluate` 读取 `getComputedStyle` 与 `getBoundingClientRect` 获得（只读页面，不改仓库）。

## 3. brief §8 四条结构约束逐条核对

### 3.1 纵向间距 8 / 13 / 21 循环

| 位置 | 实测计算样式 |
|---|---|
| 页头内边距 `.masthead` | `21px 18px`（375px）/ `21px 22px`（桌面） |
| 标题下边距 `.masthead-title` | `margin-bottom: 8px` |
| 信号徽标上边距 `.signal` | `margin-top: 13px` |
| 区块标题下边距 `.section-title` | `margin-bottom: 8px` |
| 区块引导语下边距 `.section-lead` | `margin-bottom: 13px` |
| 页脚上内边距 `.site-footer` | `padding-top: 21px` |

CSS 令牌实测：`--space-1: 8px`、`--space-2: 13px`、`--space-3: 21px`（`src/styles/base-v2.css`）。

### 3.2 区块间距 48 / 卡内 12（4:1）

| 位置 | 实测值 |
|---|---|
| 工具区与页头之间 `.tools` | `margin-top: 48px` |
| 页脚与工具区之间 `.site-footer` | `margin-top: 48px` |
| 卡片网格间距 `.tool-grid` | `gap: 12px` |
| 卡内元素间距 `.tool-card` | `gap: 12px` |

48 : 12 = 4 : 1，符合 brief §4 的映射。

### 3.3 页头右下唯一琥珀信号徽标

- `.signal` 数量：**1**（375px 与桌面均为 1）。
- 全页计算颜色为琥珀 `rgb(255,180,84)` 的元素只有：`.signal`、`.signal-dot`、`.signal-label` 三个同组节点，无其他琥珀元素。
- 结构：7px 圆点 + `ONLINE` 等宽 11px 标签（`src/components/SiteHeader.astro`、`src/styles/base-v2.css:100-124`）。
- 位置（375px）：页头内容区 x=16、宽 343；徽标 x=202.41、宽 61.34、底边 y≈137.5，位于页头右下、偏右半区（`margin: 13px 25% 0 auto`），是页面唯一一处非对称元素；其余内容全部左对齐。
- 桌面（1440px）：页头内容区 x=380、宽 680；徽标 x=817.16、宽 61.34，同样位于右下偏右位置。

### 3.4 375px 单列、无横向滚动、触控目标 ≥44px

| 指标（375×812） | 实测值 |
|---|---|
| `.tool-grid` 列 | `grid-template-columns: 343px`（单列） |
| `documentElement.scrollWidth` / `clientWidth` | 375 / 375 → **无横向滚动** |
| `body.scrollWidth` | 375 |
| 卡片数量 | 6 |
| 卡片最小宽 × 高 | 343 × 97.19px → 触控目标远大于 44×44px |
| 桌面（1440px）网格 | `334px 334px`（720px 内容区内两列，`repeat(auto-fill, minmax(260px, 1fr))`） |
| 桌面横向滚动 | 无（scrollWidth 1440 = clientWidth 1440） |

## 4. 键盘走查与焦点环

在 375px 下向页面发送 CDP `Input.dispatchKeyEvent` 合成的 Tab 键事件（**非物理键盘**），逐次记录 `document.activeElement`：

| Tab 次序 | 焦点元素 | `:focus-visible` | 计算 outline |
|---|---|---|---|
| 1 | `.tool-card` → `/password-generator/` | true | `2px solid rgb(91,214,255)`，offset 2px |
| 2 | `.tool-card` → `/software-tracker/` | true | 同上 |
| 3 | `.tool-card` → `/birthday/` | true | 同上 |
| 4 | `.tool-card` → `/concert-tracker/` | true | 同上 |
| 5 | `.tool-card` → `/go-quota/` | true | 同上 |
| 6 | `.tool-card` → `/ai-radar/` | true | 同上 |
| 7 | `BODY`（循环回绕） | false | 浏览器默认 |
| 8 | `.tool-card` → `/password-generator/` | true | 同上 |

- Tab 顺序与 `src/data/tools.ts` 的 DOM 顺序一致：password-generator → software-tracker → birthday → concert-tracker → go-quota → ai-radar。
- 第 7 次 Tab 回绕到 `BODY` 是 CDP 合成按键序列的结果，与物理键盘在浏览器 UI 与页面之间的焦点行为可能不同；本走查只用于验证页面内六卡的顺序与焦点环。
- 遍历全部 CSSOM 规则，**没有** `outline: none` / `outline-style: none` 规则；源码中只有 `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`（`src/styles/base-v2.css:59-63`）。
- `prefers-reduced-motion: reduce` 模拟下：`.tool-card` 的 `transition` 与 `transform` 均为 `none`。

## 5. 对比度（WCAG 相对亮度）

公式：对每个 sRGB 通道 `c`，先做 `c ≤ 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`，再取
`L = 0.2126·R + 0.7152·G + 0.0722·B`；对比度 `= (L亮 + 0.05) / (L暗 + 0.05)`。

复核命令：

```
node -e '
const lum = (hex) => {
  const [r,g,b] = hex.match(/[0-9a-f]{2}/gi).map(h => parseInt(h,16)/255)
    .map(c => c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
  return 0.2126*r + 0.7152*g + 0.0722*b;
};
const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((m,n)=>n-m); return (x+0.05)/(y+0.05); };
for (const [a,b] of [["#e8edf7","#0b0e14"],["#9fb0c9","#0b0e14"],["#5bd6ff","#0b0e14"]]) console.log(a,b,ratio(a,b).toFixed(2));
'
```

实测数值：

| 前景 / 背景 | 比值 | 要求 | 结果 |
|---|---|---|---|
| 正文 `#e8edf7` / 背景 `#0b0e14` | **16.45:1** | ≥4.5:1（目标 ≥7:1） | ✅ |
| muted `#9fb0c9` / 背景 `#0b0e14` | **8.76:1** | ≥4.5:1（目标 ≥7:1） | ✅ |
| muted `#9fb0c9` / 卡片 `#141a26` | **7.90:1** | ≥4.5:1（目标 ≥7:1） | ✅ |
| 正文 `#e8edf7` / 卡片 `#141a26` | **14.84:1** | ≥4.5:1 | ✅ |
| 焦点环 `#5bd6ff` / 背景 `#0b0e14` | **11.50:1** | ≥3:1（非文本） | ✅ |
| 焦点环 `#5bd6ff` / 卡片 `#141a26` | **10.38:1** | ≥3:1（非文本） | ✅ |
| 琥珀 `#ffb454` / 背景 `#0b0e14` | **10.95:1** | 参考 | ✅ |

## 6. 性能与资源

### 6.1 gzip 体积（`npm run build` 产物）

| 文件 | 原始 | gzip |
|---|---|---|
| `dist/index.html` | 2,347 B | **1,040 B** |
| `dist/_astro/index.CxSV9-f9.css` | 3,154 B | **1,272 B** |
| 合计 | 5,501 B | **2,312 B**（≤200KB，约占 1.1%） |

复核：`for f in $(find dist -type f | sort); do printf '%s raw=%s gz=%s\n' "$f" "$(wc -c < "$f")" "$(gzip -c "$f" | wc -c)"; done`。

### 6.2 Lighthouse 移动端（默认移动模拟与节流）

- 命令：`npx --yes lighthouse@13.8.0 http://127.0.0.1:4321/ --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' --output=json`
- 版本：Lighthouse 13.8.0，HeadlessChrome 159；`formFactor: mobile`、`throttlingMethod: simulate`、`fetchTime: 2026-12-16T09:15:09.910Z`
- 原始 JSON：`docs/screenshots/entry-lighthouse-mobile.json`
- **Performance 100 / Accessibility 100**
- 关键指标（JSON `numericValue` 原值，未取整）：FCP **751.07 ms**、LCP **751.07 ms**、Speed Index **751.07 ms**、TBT **0 ms**、CLS **0**；`displayValue` 显示为 `0.8 s` 是 Lighthouse 的取整展示。三项 751.07 ms 相同是该单文档页面的 Lighthouse 原始结果，不是手工取整。
- 关键审计：`color-contrast`、`link-name`、`document-title`、`html-has-lang` 全部通过

## 7. 六工具 href 与 404 核对

- 六条 href（`src/data/tools.ts`，同源绝对路径，顺序固定）：
  `/password-generator/`、`/software-tracker/`、`/birthday/`、`/concert-tracker/`、`/go-quota/`、`/ai-radar/`
- 本地基座预览（`astro preview`，只含本仓库 `dist/`）：

  | 路径 | 状态 |
  |---|---|
  | `/` | 200 |
  | `/_astro/index.CxSV9-f9.css` | 200 |
  | 六个工具路径 | 均 404 |

  这是**预期**结果：本仓库只构建入口页，六个工具属于旧侧 `/var/www/html`，生产由 `deploy/nginx/intranet-nav.conf` 的 `location / { try_files $uri $uri/ =404; }`（默认 root 旧侧）承接；`/birthday/` 另有 include，`/software-tracker/` 等有 data alias。
- 现网核对（本 ticket）：`curl https://gz-server.tail91d850.ts.net/...` 在本机返回 curl exit 6（无法解析主机名），即本机当前未连接 Tailscale 内网，无法独立复测。
- 现网核对（**主窗口实测，本 ticket 未独立复测**）：合并前主窗口对六链接执行 curl：`/password-generator/`、`/software-tracker/`、`/concert-tracker/`、`/go-quota/`、`/ai-radar/` 均 **200**，`/birthday/` **302**（重定向，非 404）。因此现网六链接无 404。
- 结论：现网无 404（依据主窗口实测）；本 ticket 自身的复测仍 **blocked:需 Tailscale 内网连通**。本地静态证据（`src/data/tools.ts` + `deploy/nginx/intranet-nav.conf`）显示六路径均由旧侧提供，非基座产物缺失。

## 8. 产物内联 / 外链检查

`npm run check:dist` 通过（2 个文件，无内联、无外链）。逐项 grep 结果：

| 模式 | 匹配数 |
|---|---|
| `<style` | 0 |
| `<script`（产物中任何 script） | 0 |
| ` on*=` 事件属性（如 `onclick=`） | 0 |
| ` style=` 属性 | 0 |
| `javascript:` | 0 |
| `http://` / `https://` | 0 |

旧 `assets/css/base.css` 未被修改（`git status --porcelain assets/` 为空）。

## 9. 未完成 / 阻塞项

1. **六 href 现网 404 核对**：现网结果由主窗口实测（5×200 + `/birthday/` 302，无 404）；本 ticket 因本机 DNS 无法解析 `gz-server.tail91d850.ts.net`，独立复测 `blocked:需 Tailscale 内网连通`。其余项均已完成。
2. 未使用 Playwright 截图（本机无 Playwright 浏览器内核）；改用已安装的 Chrome 无头模式，截图为真实渲染，不是伪造或手绘。
3. Lighthouse 为本地预览环境的移动端结果；生产 nginx 的头与缓存策略由 T3/S7 负责，不在本报告范围。

## 10. 可复核命令清单

截图可一键重跑：`bash scripts/screenshots.sh`（构建 + preview + Chrome 无头截图）。下列命令供逐条复核：

```
npm ci && npm run build && npm run check:dist
npm run preview -- --port 4321 --host 127.0.0.1
CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=375,812 --screenshot=docs/screenshots/entry-375.png http://127.0.0.1:4321/
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1440,900 --screenshot=docs/screenshots/entry-desktop.png http://127.0.0.1:4321/
npx --yes lighthouse@13.8.0 http://127.0.0.1:4321/ --only-categories=performance,accessibility \
  --chrome-flags='--headless=new --disable-gpu' --output=json
for f in $(find dist -type f | sort); do printf '%s raw=%s gz=%s\n' "$f" "$(wc -c < "$f")" "$(gzip -c "$f" | wc -c)"; done
```
