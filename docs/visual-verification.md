# 入口页视觉、可访问性与性能验收报告（B 精密光栅）

- 项目：gz-intranet-frontend-redesign（入口页基座）
- 分支：`s4/T4`，基线 `3f8a2c2`（T1 + T3 + T2 已合并）
- 日期：2026-12-17
- 验收对象：`src/pages/index.astro` 渲染的入口页（B 精密光栅）
- 结论：**视觉、键盘、对比度、体积与 Lighthouse 项均通过；真机 iPhone 与「炫酷 / 高端」的最终判断留给 S5 用户确认。**

> **S8 复核（2026-12-17）**：`bash scripts/screenshots.sh` 重跑后六张 PNG 的 sha256 与下方 §2 完全一致（界面自 S4 起未变）；生产侧的入口状态与观察窗结果记录在本次交付的运行记录里，本公开文档只写占位符。真机 iPhone 与审美确认仍未完成，留给 S9 用户决定。

> **历史报告**：旧「深空仪表台」方向的验收报告已被本文件取代，不再作为现状。原文与旧截图保留在 git 历史（`git show 36d34fe:docs/visual-verification.md`），本目录只保留 B 方向的证据。

## 0. 验收结论一览

| 验收项 | 结果 | 证据 |
|---|---|---|
| 375 / 桌面静态截图（视口 + 全页） | ✅ | 375×812、375×1538 全页、1440×900，§2 |
| 桌面指针特效截图 | ✅ | CDP 注入指针 (900, 380)，§2 |
| `prefers-reduced-motion` 证据 | ✅ | 截图与静态图逐像素相同；卡片 `transition/transform: none`，§2 / §3 |
| 触屏证据 | ✅ 模拟 | `hover: none` + `pointer: coarse`；真机 iPhone 留 S5，§2 / §9 |
| 375px 单列、无横向滚动、触控 ≥44px | ✅ | 单列 343px；scrollWidth 375 = clientWidth 375；卡高 176px，§3 |
| 桌面至少两列 | ✅ | 1440px 下三列（`minmax(280px, 1fr)`），§3 |
| Tab 可达六卡、焦点环可见、无 `outline: none` | ✅ | CDP 合成 Tab 走查，§4 |
| 对比度：正文 / muted ≥4.5:1、焦点环 ≥3:1 | ✅ | 正文 18.50、muted 5.96 / 5.79、强调 17.72 / 17.21，§5 |
| 入口页核心资源 gzip ≤200KB | ✅ | 逐文件合计 **4,027 B**，§6.1 |
| Lighthouse 移动端性能 / 可访问性 ≥90 | ✅ 100 / 100 | Lighthouse 13.8.0，原始 JSON 落盘，§6.2 |
| 六 href 在 `dist/index.html` 各出现一次 | ✅ | 6/6 各 1 次，§7 |
| 产物零内联、零外链、JS 零网络 | ✅ | `npm run check:dist` + 逐项 grep，§8 |
| `npm audit --audit-level=high` | ✅ 退出码 0 | 4 moderate（无 high/critical），§9 |

## 1. 环境与构建

| 项 | 值 |
|---|---|
| 平台 | macOS 27.3（darwin），工作区 `/Users/<user>/Documents/opencode/wt-gz-intranet-frontend-redesign-T4` |
| Node / npm | v24.24.0 / 11.21.3（满足 `>=22.23.4`） |
| 浏览器 | Google Chrome 159.0.8154.108（`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`） |
| Lighthouse | 13.8.0（`npx --yes lighthouse@13.8.0`，只进 npx 缓存，不写入 `package.json` / `package-lock.json`） |
| 预览 | `npm run preview -- --port 4321 --host 127.0.0.1`（`astro preview`） |

构建门禁全部通过：

```text
$ npm ci
$ npm run build
$ npm run check:dist
check-dist: 干净（3 个文件，其中 1 个 HTML、1 个 CSS、1 个 JS；无内联、无外链、JS 无网络）
```

## 2. 截图

| 文件 | 像素尺寸 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `docs/screenshots/entry-375.png` | 375×812 | 视口 | 静态；无指针特效 |
| `docs/screenshots/entry-375-full.png` | 375×1538 | 全页（CDP `captureBeyondViewport`） | 六卡与页脚完整；「full page」指整页，不是 `full` 特效档位（375px 下是 `touch`） |
| `docs/screenshots/entry-1440.png` | 1440×900 | 视口 | 静态；三列 |
| `docs/screenshots/entry-1440-pointer.png` | 1440×900 | 视口 | 指针注入 (900, 380)：显影、聚光、准星、读数 |
| `docs/screenshots/entry-1440-reduced.png` | 1440×900 | 视口 | `prefers-reduced-motion: reduce`；与静态图逐像素相同 |
| `docs/screenshots/entry-375-touch.png` | 375×812 | 视口 | 触屏模拟；与静态图逐像素相同 |

- `entry-1440.png` 与 `entry-1440-reduced.png` 的 sha256 相同、`entry-375.png` 与 `entry-375-touch.png` 的 sha256 相同：这正是降级验收要求的「只留静态网格」——特效层在非 `full` 档完全隐藏。
- `entry-1440-pointer.png` 的 sha256 与其他不同，证明特效层确实在 `full` 档绘制。
- 一键重跑：`bash scripts/screenshots.sh`；单张命令：

  ```text
  node scripts/cdp-shot.mjs --url http://127.0.0.1:4321/ --out docs/screenshots/entry-1440-pointer.png \
    --width 1440 --height 900 --pointer 900,380
  node scripts/cdp-shot.mjs --url http://127.0.0.1:4321/ --out docs/screenshots/entry-375-full.png \
    --width 375 --height 812 --full-page
  node scripts/cdp-shot.mjs --url http://127.0.0.1:4321/ --out docs/screenshots/entry-1440-reduced.png \
    --width 1440 --height 900 --reduced-motion
  node scripts/cdp-shot.mjs --url http://127.0.0.1:4321/ --out docs/screenshots/entry-375-touch.png \
    --width 375 --height 812 --touch
  ```

## 3. 布局、响应式与降级

数值通过 Chrome DevTools Protocol 的 `Runtime.evaluate` 读取 `getComputedStyle` 与 `getBoundingClientRect`（只读页面）。

| 指标 | 375px | 1440px |
|---|---|---|
| `documentElement.scrollWidth` / `clientWidth` | 375 / 375（无横向滚动） | 1440 / 1440 |
| `.tool-grid` 列 | `343px`（单列） | `330.656px 330.672px 330.656px`（三列） |
| 卡片最小宽 × 高 | 343 × 176px（触控目标 ≥44px） | 330.66 × 176px |
| 卡片数量 | 6 | 6 |
| `h1` 数量 | 1 | 1 |

- 间距令牌：`--space-1: 8px`、`--space-2: 13px`、`--space-3: 21px`、`--section-gap: 48px`、`--card-gap: 12px`；桌面网格为 `repeat(auto-fill, minmax(280px, 1fr))`。
- `prefers-reduced-motion: reduce`：`.tool-card` 的 `transition: none`、`transform: none`；特效层 `display: none`。
- `hover: none`：`@media (hover: none)` 重置 hover 的边框、背景与位移，不出现粘滞 hover。
- 媒体条件实时切换（`matchMedia` 的 `change` 监听）：CDP 实测 `full → reduced → touch → full`，切到非 `full` 时 `--mx/--my` 被清除、不再写入；切回 `full` 后重新跟随。

## 4. 键盘走查与焦点环

CDP `Input.dispatchKeyEvent` 合成 Tab（**非物理键盘**），每次记录 `document.activeElement`：

| Tab 次序 | 焦点元素 | `:focus-visible` | 计算 outline |
|---|---|---|---|
| 0 | `BODY` | false | 浏览器默认（无自定义规则） |
| 1 | `/password-generator/` | true | `2px solid rgb(214,255,75)`，offset 3px |
| 2 | `/software-tracker/` | true | 同上 |
| 3 | `/birthday/` | true | 同上 |
| 4 | `/concert-tracker/` | true | 同上 |
| 5 | `/go-quota/` | true | 同上 |
| 6 | `/ai-radar/` | true | 同上 |
| 7 | `BODY`（回绕） | false | 浏览器默认 |

- 顺序与 `src/data/tools.ts` 的数组顺序一致。
- 遍历 CSSOM：**没有** `outline: none` / `outline-style: none`；源码仅有 `:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }`（`src/styles/base-v2.css`）。

## 5. 对比度（WCAG 相对亮度）

公式：sRGB 通道先做 `c ≤ 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`，再取 `L = 0.2126·R + 0.7152·G + 0.0722·B`；对比度 `= (L亮 + 0.05) / (L暗 + 0.05)`。

| 前景 / 背景 | 比值 | 要求 | 结果 |
|---|---|---|---|
| 正文 `#f4f4f2` / 背景 `#050506` | **18.50:1** | ≥4.5:1 | ✅ |
| 正文 `#f4f4f2` / 面板 `#0a0a0b` | **17.97:1** | ≥4.5:1 | ✅ |
| muted `#8b8b88` / 背景 `#050506` | **5.96:1** | ≥4.5:1（目标 7:1） | ✅ AA，未达 7:1 目标（见 §9） |
| muted `#8b8b88` / 面板 `#0a0a0b` | **5.79:1** | ≥4.5:1（目标 7:1） | ✅ AA，未达 7:1 目标（见 §9） |
| 强调 `#d6ff4b` / 背景 `#050506` | **17.72:1** | 参考 | ✅ |
| 强调 `#d6ff4b` / 面板 `#0a0a0b` | **17.21:1** | 参考 | ✅ |
| 焦点环 `#d6ff4b` / 背景 `#050506` | **17.72:1** | ≥3:1（非文本） | ✅ |

复核命令：

```text
node -e '
const lum = (hex) => {
  const [r,g,b] = hex.match(/[0-9a-f]{2}/gi).map(h => parseInt(h,16)/255)
    .map(c => c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
  return 0.2126*r + 0.7152*g + 0.0722*b;
};
const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((m,n)=>n-m); return ((x+0.05)/(y+0.05)).toFixed(2); };
for (const [a,b] of [["#f4f4f2","#050506"],["#8b8b88","#050506"],["#8b8b88","#0a0a0b"],["#d6ff4b","#050506"]]) console.log(a,b,ratio(a,b));
'
```

## 6. 性能与资源

### 6.1 gzip 体积（`npm run build` 产物）

| 文件 | 原始 | gzip |
|---|---|---|
| `dist/index.html` | 3,700 B | **1,231 B** |
| `dist/_astro/PointerOverlay.<hash>.css` | 9,959 B | **2,591 B** |
| `dist/_astro/PointerOverlay.astro_astro_type_script_index_0_lang.<hash>.js` | 1,975 B | **930 B** |
| 入口页核心合计 | 15,634 B | **4,752 B**（≤200KB，约 2.3%） |
| `dist/password-generator/index.html` | 4,176 B | **1,640 B** |
| `dist/password-generator/app.js` | 7,343 B | **2,403 B** |
| `dist/password-generator/crypto.js` | 12,683 B | **4,638 B** |

以上为 **2026-12-18（S8）** 在本机重跑 `npm run build` 后按下列命令实测；最大单资源 gz 4,638 B，远低于 200 KB。工具骨架模板在 `src/templates/tool-skeleton.astro`，不是页面、不参与构建；`dist/` 含入口页与密码生成器两套产物。复核：

```text
for f in $(find dist -type f | sort); do printf '%s raw=%s gz=%s\n' "$f" "$(wc -c < "$f")" "$(gzip -c "$f" | wc -c)"; done
```

### 6.2 Lighthouse 移动端（默认移动模拟与节流）

- 命令：`npx --yes lighthouse@13.8.0 http://127.0.0.1:4321/ --only-categories=performance,accessibility --chrome-flags='--headless=new --disable-gpu' --output=json --output-path=docs/screenshots/entry-lighthouse-mobile.json`
- 版本：Lighthouse 13.8.0；`formFactor: mobile`、`throttlingMethod: simulate`；`fetchTime: 2026-12-17T06:26:22.542Z`
- 原始 JSON：`docs/screenshots/entry-lighthouse-mobile.json`
- **Performance 100 / Accessibility 100**
- 指标（JSON `numericValue` 原值）：FCP **751.45 ms**、LCP **751.45 ms**、Speed Index **751.45 ms**、TBT **0 ms**、CLS **0**
- 关键审计：`color-contrast`、`link-name`、`document-title`、`html-has-lang`、`aria-hidden-focus` 全部通过

## 7. 六工具 href

```text
$ grep -o 'href="/[a-z-]*/"' dist/index.html | sort | uniq -c
   1 href="/ai-radar/"
   1 href="/birthday/"
   1 href="/concert-tracker/"
   1 href="/go-quota/"
   1 href="/password-generator/"
   1 href="/software-tracker/"
```

六条 href 与 `src/data/tools.ts` 完全一致，各出现一次；`git diff --exit-code 36d34fe -- src/data/tools.ts` 为空。本地预览不包含其余五个工具页面（它们由旧侧 nginx 提供）；密码生成器新页已在 S7 部署并由新侧 `location ^~ /password-generator/` 提供，严格 CSP 验收见 `deploy/nginx/csp-report-only.md`。

## 8. 产物内联 / 外链 / JS 零网络检查

`npm run check:dist` 通过（3 个文件：1 HTML、1 CSS、1 JS；无内联、无外链、JS 无网络）。逐项 grep `dist/`：

| 模式 | 匹配数 |
|---|---|
| `<style` | 0 |
| 无 `src` 的 `<script>` | 0 |
| `on*=` 事件属性 | 0 |
| `style=` 属性 | 0 |
| `javascript:` | 0 |
| `http://` / `https://` | 0 |

- 产物中唯一的脚本：`<script type="module" src="/_astro/PointerOverlay.astro_astro_type_script_index_0_lang.<hash>.js">`（同源外部模块，非内联）。
- 该 JS 无 `fetch(` / `XMLHttpRequest` / `WebSocket` / 外链字面量（T3 门禁覆盖）。
- 旧 `assets/css/base.css` 未被修改（`git status --porcelain assets/` 为空）。

## 9. 未完成 / 遗留项（不自行放宽）

1. **真机 iPhone Safari** 的触屏、reduced-motion 与视觉确认：代理只能用 CDP 模拟，需 S5 由用户真机确认（`待验证`）。
2. **「炫酷 / 高端」的审美确认**：由用户看截图判断，代理不自勾（S5 / S9）。
3. **muted 未达 7:1 目标**：5.96 / 5.79 已过 AA；若需 7:1，把 `--muted` 调到 `#9a9a94`（实测约 7.20 / 7.00），属令牌微调，由用户 / S5 决定。
4. **生产环境 CSP 响应头与六工具路径可达性**：S7 已在生产只读核对（入口 80/8443 均 200、CSP 与钉死值一致、六工具入口与数据白名单未回归），细节在运行记录；本报告仍只覆盖本地静态产物。真机浏览器复核属 S9。
5. Lighthouse 为本地预览环境的移动端结果；`npm audit` 现有 4 个 moderate 告警（无 high / critical，`--audit-level=high` 退出码 0），依赖升级不在本 run。
6. 触屏「弱化聚光」实验：默认关，未开启，未留证据。

## 10. 可复核命令清单

```text
npm ci && npm run build && npm run check:dist && npm test
bash scripts/screenshots.sh
npm run preview -- --port 4321 --host 127.0.0.1
npx --yes lighthouse@13.8.0 http://127.0.0.1:4321/ --only-categories=performance,accessibility \
  --chrome-flags='--headless=new --disable-gpu' --output=json --output-path=docs/screenshots/entry-lighthouse-mobile.json
for f in $(find dist -type f | sort); do printf '%s raw=%s gz=%s\n' "$f" "$(wc -c < "$f")" "$(gzip -c "$f" | wc -c)"; done
grep -o 'href="/[a-z-]*/"' dist/index.html | sort | uniq -c
```
