# 入口页截图与 Lighthouse 原始数据（S4 · B 精密光栅）

本目录是 S4（T4）视觉与可访问性验收的真实产物，不是占位图；旧「深空仪表台」方向的证据已随方向重做归档在 git 历史（`36d34fe`）。

| 文件 | 像素尺寸 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `entry-375.png` | 375×812 | 视口截图 | 375px 静态视口（无指针特效） |
| `entry-375-full.png` | 375×1538 | 全页截图（CDP `captureBeyondViewport: true`） | 375px 宽，六张卡与页脚完整；「full page」指整页，不是 `full` 特效档位（375px 下是 `touch`） |
| `entry-1440.png` | 1440×900 | 视口截图 | 桌面静态视口，三列 |
| `entry-1440-pointer.png` | 1440×900 | 视口截图 | CDP 注入指针 (900, 380)：显影 / 聚光 / 准星 / 读数四层 |
| `entry-1440-reduced.png` | 1440×900 | 视口截图 | `prefers-reduced-motion: reduce`；与静态图逐像素相同（特效层关闭） |
| `entry-375-touch.png` | 375×812 | 视口截图 | 触屏模拟（`hover: none`、`pointer: coarse`）；与静态图逐像素相同 |
| `entry-lighthouse-mobile.json` | — | — | Lighthouse 13.8.0 原始 JSON（移动端，`throttlingMethod: simulate`） |
| `pg-375.png` | 375×812 | 视口截图 | 密码生成器 375px 静态视口（A 青柠微差） |
| `pg-1440.png` | 1440×900 | 视口截图 | 密码生成器桌面静态视口：算法选择、主记忆串输入、长度预设 |
| `pg-1440-reduced.png` | 1440×900 | 视口截图 | `prefers-reduced-motion: reduce`；与子页静态图逐像素相同 |
| `pg-375-touch.png` | 375×812 | 视口截图 | 触屏模拟（`hover: none`、`pointer: coarse`）；与子页静态图逐像素相同 |

PNG sha256：

```text
715155c8f3df1dcf28b8de492f9d65026a352a0eb62340117ce82217fe8b89f9  entry-1440-pointer.png
013dfc2b7c343b3191009387366393892b6cde46f01642169cf68a8444e0eeec  entry-1440-reduced.png
013dfc2b7c343b3191009387366393892b6cde46f01642169cf68a8444e0eeec  entry-1440.png
27793027f0307f7f04be7ea123726643cb865c88f20e3108af30676dddd47987  entry-375-full.png
7e4a37aeedfa726f2fa37d36f2bd0689a3653506c93f2eed815af39069971466  entry-375-touch.png
7e4a37aeedfa726f2fa37d36f2bd0689a3653506c93f2eed815af39069971466  entry-375.png
208f85d9eae1129fcde4c532990e3b7cb83f48b187d57b225569dd542751cbea  pg-1440-reduced.png
208f85d9eae1129fcde4c532990e3b7cb83f48b187d57b225569dd542751cbea  pg-1440.png
9798e10ff3d98328391add9ff3515602e4163dcf73751c9fec828a52e75ff3d8  pg-375-touch.png
9798e10ff3d98328391add9ff3515602e4163dcf73751c9fec828a52e75ff3d8  pg-375.png
```

- 浏览器：Google Chrome（无头模式 `--headless=new`），设备像素比 1。
- 页面来源：本仓库 `npm run build` 产物，经 `astro preview` 在 `http://127.0.0.1:4321/` 提供。
- 脱敏演示文案：`scripts/screenshots.sh` 传 `--public-demo`，采集时只把页面上的内网专属品牌名、副标题、状态徽标与系统标签替换为通用演示值（例如品牌 `Homebase`、徽标 `DEMO`、`Self-hosted · static · local-first / 自托管 · 静态直出 · 本地优先`、`HOME // TOOL 01`），不改产品源码；其余像素是真实渲染。截图属于示例部署（example deployment）。
- 最近一次重跑：**2026-12-18（S8 公开脱敏轮）**，十张 PNG 由 `bash scripts/screenshots.sh` 生成；因替换了内网专属文案，哈希与 S4/S5 原始出图不同，布局、特效档位与配色未变。
- 一键重跑：`bash scripts/screenshots.sh`（内部调用 `scripts/cdp-shot.mjs`；同时生成入口页与密码生成器子页截图）。若端口已被占用，脚本会复用同一端口上的预览服务；确认它服务的是本仓库页面（脚本会检查页面标记），否则用 `PORT=<空闲端口>` 重跑。Astro 的 preview 守护进程若已在跑，会复用其端口，可先用 `npx astro preview stop` 停掉。
- 逐条布局数值、对比度、体积与 Lighthouse 结果见 `docs/visual-verification.md`。
