# 入口页截图与 Lighthouse 原始数据（S4 · B 精密光栅）

本目录是 S4（T4）视觉与可访问性验收的真实产物，不是占位图；旧「深空仪表台」方向的证据已随方向重做归档在 git 历史（`36d34fe`）。

| 文件 | 像素尺寸 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `entry-375.png` | 375×812 | 视口截图 | 375px 静态视口（无指针特效） |
| `entry-375-full.png` | 375×1538 | 全页截图（CDP `captureBeyondViewport: true`） | 375px 宽，六张卡与页脚完整 |
| `entry-1440.png` | 1440×900 | 视口截图 | 桌面静态视口，三列 |
| `entry-1440-pointer.png` | 1440×900 | 视口截图 | CDP 注入指针 (900, 380)：显影 / 聚光 / 准星 / 读数四层 |
| `entry-1440-reduced.png` | 1440×900 | 视口截图 | `prefers-reduced-motion: reduce`；与静态图逐像素相同（特效层关闭） |
| `entry-375-touch.png` | 375×812 | 视口截图 | 触屏模拟（`hover: none`、`pointer: coarse`）；与静态图逐像素相同 |
| `entry-lighthouse-mobile.json` | — | — | Lighthouse 13.8.0 原始 JSON（移动端，`throttlingMethod: simulate`） |

PNG sha256：

```text
92eadccf9c988799d15f0f3928ad847aac432bae597ba1b9b2d94d9b8a8dade9  entry-1440-pointer.png
111368995f7a9b2b571bc49b82e424ec4c56e647fb534a10f8fd82d7c23fd363  entry-1440-reduced.png
111368995f7a9b2b571bc49b82e424ec4c56e647fb534a10f8fd82d7c23fd363  entry-1440.png
1694ec6a52db7415af776803a84baa798ca168e9b62b6ced46ac2ae73770f137  entry-375-full.png
818566bd3c99d33aaa7bff710b7fcedcfa966366f2b2ddb19e92debb7f9cdd5e  entry-375-touch.png
818566bd3c99d33aaa7bff710b7fcedcfa966366f2b2ddb19e92debb7f9cdd5e  entry-375.png
```

- 浏览器：Google Chrome（无头模式 `--headless=new`），设备像素比 1。
- 页面来源：本仓库 `npm run build` 产物，经 `astro preview` 在 `http://127.0.0.1:4321/` 提供。
- 一键重跑：`bash scripts/screenshots.sh`（内部调用 `scripts/cdp-shot.mjs`）。
- 逐条布局数值、对比度、体积与 Lighthouse 结果见 `docs/visual-verification.md`。
