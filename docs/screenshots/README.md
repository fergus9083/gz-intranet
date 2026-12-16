# 入口页截图（T6）

本目录是 T6 视觉与可访问性验收的真实截图，不是占位图：

| 文件 | 尺寸 | 视口 |
|---|---|---|
| `entry-375.png` | 375×812 | 375px 窄屏（单列六卡） |
| `entry-desktop.png` | 1440×900 | 桌面（720px 内容区居中，两列） |

- 浏览器：Google Chrome 159.0.8154.108，无头模式（`--headless=new`），设备像素比 1。
- 页面来源：本仓库 `npm run build` 产物，经 `astro preview` 在 `http://127.0.0.1:4321/` 提供。
- 生成命令与逐条测量结果见 `docs/visual-verification.md` §2–§4。
- 本机未安装 Playwright 浏览器内核，因此没有使用 Playwright；Chrome 截图是真实渲染结果。
