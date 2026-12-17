# 接入新工具

目标：从「加一条工具元数据」到入口页「可见新卡」，并说清什么时候需要新页面、什么时候只改 `tools.ts`。

适用标准：`docs/standards/base/tool-metadata.md`（ID `base.tool-metadata`）。页面模板：`src/templates/tool-skeleton.astro`。

---

## 0. 先判断要改什么

| 情况 | 要改 | 不用改 |
| --- | --- | --- |
| 工具页已经可访问（旧侧 `/var/www/html/<id>/`、代理或 alias 已存在） | 只在 `src/data/tools.ts` 加一条 `Tool` | 页面、共享组件、样式 |
| 工具还没有页面 | `src/pages/<slug>.astro`（从骨架复制）+ `tools.ts` 加一条 `Tool` + 让 nginx 能提供该路径 | `BaseLayout`、共享组件、`base-v2.css` 令牌 |

入口页的卡片**只**来自 `tools.ts`。有没有新页面不影响「可见新卡」，但会影响点进去是否能打开。

---

## 1. 加一条工具元数据（最小改动）

编辑 `src/data/tools.ts`，在 `tools` 数组里加一条：

```ts
{
  id: 'go-quota',                      // kebab-case，唯一，与 URL 路径段一致
  title: 'Go 额度',                    // 中文展示名
  desc: '查看 Go 相关额度与用量状态。',  // 一句中文说明
  href: '/go-quota/',                  // 同源绝对路径，以 / 开头
  // status: 'available',             // 可选，默认 available；未上线可写 'pending'
}
```

规则（摘自 `docs/standards/base/tool-metadata.md`）：

- 必填 `id`、`title`、`desc`、`href`；`status` 可选（`available` | `pending`，默认 `available`）。
- `id`：kebab-case，与部署 URL 路径段一致，且在数组内唯一。
- `href`：同源绝对路径（以 `/` 开头）。不得用相对路径、外链 `https://...` 或 `javascript:`。
- 不要在页面里另写卡片数据；页面只渲染 `tools`。

保存后运行 `npm run dev`，入口页应立即出现新卡。这就是「只改 `tools.ts`」的完整流程。

---

## 2. 需要新页面时

只有当工具还没有可访问页面时才需要。

1. 复制模板：

   ```bash
   cp src/templates/tool-skeleton.astro src/pages/<slug>.astro
   ```

2. 改 `BaseLayout` 的 `title` / `description`，替换 `<section>` 里的占位内容。保留 `BaseLayout` 包裹即可获得共享页头与页脚。
3. 在 `src/data/tools.ts` 加一条 `Tool`，`href` 用 `/<slug>/`（与 `id`、页面文件名一致）。
4. 样式加到 `src/styles/base-v2.css`（复用现有令牌），或在页面/组件里写普通 CSS。不要写内联 `style=`、`<style>` 块、`on*=` 事件属性或外链资源。
5. 服务路径：Astro 会把页面构建为 `dist/<slug>/index.html`，但当前 nginx 只从新侧 `/var/www/base` 提供 `/` 与 `/_astro/`。要让 `/<slug>/` 可访问，需在 `deploy/nginx/intranet-nav.conf` 增加对应 `location`（或把页面部署到旧侧 `/var/www/html`）。这属于部署配置，按 `deploy/DEPLOY.md` 与 `deploy/nginx/csp-report-only.md` 执行；共享层本身不用改。

骨架页的结构可直接参考 `src/templates/tool-skeleton.astro`：

```astro
---
import BaseLayout from '../layouts/BaseLayout.astro';
---

<BaseLayout title="工具名 · 内网导航" description="一句话简介。">
  <section class="tools" aria-labelledby="tool-title">
    <h2 class="section-title" id="tool-title">工具名</h2>
    <p class="section-lead">使用说明。</p>
    <!-- 工具界面：普通 HTML + 共享样式类 -->
  </section>
</BaseLayout>
```

---

## 3. 样式放哪

- 首选 `src/styles/base-v2.css`：用现有令牌（`--bg`、`--panel`、`--line`、`--text`、`--muted`、`--accent`、`--space-*` 等），保持「精密光栅（B）：近黑点阵网格 + 硬边仪器面板 + 柠檬绿单强调」。
- 不新增 UI 库、Tailwind、Preact、外部字体或 CDN。
- 产物必须零内联、零外链（严格 CSP 无 `unsafe-inline` / `unsafe-eval`）。
- 指针特效不是默认项：普通工具页不要复制特效层。确实需要时复用 `src/components/PointerOverlay.astro` 与 `src/scripts/pointer-*`，并遵守 `docs/standards/base/pointer-effects.md`（三档降级、CSSOM 写入、零网络）。

---

## 4. 自检

```bash
npm run build && npm run check:dist
```

- `build` 应生成 `dist/index.html`、`dist/<slug>/index.html`（若建了页面）与 `dist/_astro/*.css`。
- `check:dist` 应输出 `check-dist: 干净`；若报违规，按提示修正（常见是内联 `style=`、`<style>` 块或 `https://` 外链）。
- 也可运行 `npm test` 跑门禁自身的单元测试。

手动核对：

- [ ] 入口页出现新卡，顺序符合预期（数组顺序即展示顺序）。
- [ ] 点击新卡跳到 `href` 且不是 404（页面已部署或已映射）。
- [ ] 375px 宽度无横向滚动；键盘 Tab 到卡片有可见焦点环。
- [ ] `id` 唯一、kebab-case，且与路径段一致。
- [ ] 没有改 `BaseLayout`、共享组件或旧侧 `assets/css/base.css`。

---

## 5. 常见错误

| 症状 | 原因 | 修正 |
| --- | --- | --- |
| 构建后入口页没有新卡 | 改错文件或写到了数组外 | 只改 `src/data/tools.ts` 的 `tools` 数组 |
| `check:dist` 报 `style= 属性` | 页面写了内联样式 | 移到 `base-v2.css` 或普通 CSS 类 |
| `check:dist` 报 `http(s):// 外链` | 引用了 CDN / 外部字体 | 改用同源资源或系统字体 |
| 卡片在，点开 404 | 页面不存在或 nginx 未提供该路径 | 建页面并在 nginx 映射到新侧，或放到旧侧 |
| 卡片顺序不对 | 数组顺序即展示顺序 | 调整数组中的位置 |
