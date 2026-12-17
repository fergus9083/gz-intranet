# 0001 静态前端基座选用 Astro

- 状态：已确认（S1 提议，S3 拆分拷问经用户确认 2026-12-16）
- 日期：2026-12-16

## 背景

gz-intranet 是部署在 nginx 上的内网多页导航站，现有入口页与六个工具是手写 HTML + 一份 `base.css`，无构建、无组件复用。需求明确要求「构建工具 + 前端框架 + 多页共享组件」，同时保持纯静态部署、严格 CSP、无外部 CDN。

## 决策

采用 **Astro 7（静态输出）** 作为基座：

- 页面用 `src/pages/` 文件路由，每页输出静态 HTML（MPA）。
- 共享层用 `.astro` 布局与组件（props / slots / scoped CSS）。
- 构建由 Astro 内置的 Vite 完成；不额外装 bundler。
- 入口页默认零客户端 JS；需要交互时再按岛引入 Preact（当前不装）。
- 后续注记（S4，2026-12-17）：入口页新增了一个同源外部的 vanilla 指针装饰模块（`src/scripts/pointer-effect.js`），不是框架岛，也没有引入 Preact 或任何运行时依赖。它遵守严格 CSP，三档降级见 `docs/standards/base/pointer-effects.md`。
- 样式用普通 CSS + 设计令牌，不引入 UI 库或 Tailwind。

## 后果

- 正面：一个工具链同时覆盖构建、组件、多页与资源哈希；默认零 JS，性能与 CSP 友好；`public/` 可容纳旧工具；MIT 许可证。
- 负面：Astro 的直接依赖较多（含 Vite、Rolldown、Shiki 等），安装与审计面比 Eleventy 大；`.astro` 语法是新学习成本；默认 `inlineStylesheets: 'auto'` 必须显式改成 `never`，否则会重新引入内联样式。
- 中性：需要锁定精确版本并提交 lockfile；Node 要求 ≥ 22.23.4。
- 替换成本（拷问结论）：Astro 把路由 / 组件 / 资源管线绑在一起，将来替换需重写页面骨架；缓解是基座 API 很薄——共享组件只用标准 HTML / CSS、页面数据放普通模块，不把业务逻辑写进工具专有配置。Eleventy 是更轻的后路。
- 供应商绑定（拷问结论）：无商业绑定，三者均 MIT，产物是普通静态文件；不装官方 adapter、不引入托管平台运行时。

## 被否决的选项

- **Vite 8 + Vue 3.5**：组件成熟，但多页要手工配置，每页带 Vue 运行时；去 inline 与 CSP 仍需自己加检查。
- **Eleventy 3.1**：依赖更小、模板稳定，但组件模型弱（includes / WebC），CSS / JS 管线要另配，等于两套工具。
- **Homer 等成品仪表板**：配置驱动的链接启动页，不能作为自定义工具页的共享组件基座。
- **保持手写 HTML + base.css**：无法解决复制粘贴与结构级维护性。
