# 入口页截图与 Lighthouse 原始数据（T6）

本目录是 T6 视觉与可访问性验收的真实产物，不是占位图。

| 文件 | 像素尺寸 | 视口 / 全页 | 说明 |
|---|---|---|---|
| `entry-375.png` | 375×812 | 视口截图 | 375px 视口；812px 高只显示前 5 张卡（第 5 张底部约 2.4px 被裁），第 6 张在视口外 |
| `entry-375-full.png` | 375×1062 | 全页截图（CDP `Page.captureScreenshot`，`captureBeyondViewport: true`） | 375px 宽，六张卡与页脚完整 |
| `entry-desktop.png` | 1440×900 | 视口截图 | 桌面；内容约 695px 高，全部落在 900px 视口内 |
| `entry-desktop-full.png` | 1440×900 | 全页截图（同上） | 内容不超视口，与 `entry-desktop.png` 逐像素相同（sha256 相同） |
| `entry-lighthouse-mobile.json` | — | — | Lighthouse 13.8.0 原始 JSON（移动端，`throttlingMethod: simulate`） |

PNG sha256：

```
bc968728cc65adf35a6b3e9e24b2cd2a5f987bcf7ccce0f35dd95e8a02a735e4  entry-375-full.png
5fb405496ddc017493ad1688377497bc3d022338f721f59916db9d7351cd93c8  entry-375.png
beadde6cdf9340bd56ae1eaa445ae3fad80b6ca99ddbcbe34ada1fadbd83db77  entry-desktop-full.png
beadde6cdf9340bd56ae1eaa445ae3fad80b6ca99ddbcbe34ada1fadbd83db77  entry-desktop.png
```

- 浏览器：Google Chrome 159.0.8154.108，无头模式（`--headless=new`），设备像素比 1。
- 页面来源：本仓库 `npm run build` 产物，经 `astro preview` 在 `http://127.0.0.1:4321/` 提供。
- 视口截图命令、全页测量与逐条布局数值见 `docs/visual-verification.md` §2–§4。
- 本机未安装 Playwright 浏览器内核，因此没有使用 Playwright；Chrome 截图是真实渲染结果。
