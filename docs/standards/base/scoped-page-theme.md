# 子页完整视觉主题（scoped page theme）

- ID：`base.scoped-page-theme`
- 适用：需要「与入口页不同的一整套视觉方向」的基座子页；`src/pages/<slug>.astro`、子页专属样式文件（本 run 首个采用者：演唱会行程页 C 深空炽光）
- 状态：有效（2026-12-18 S3 立）
- 与 `base.scoped-token-delta` 的区别：后者只覆盖**已有令牌的取值**（小幅微差）；本标准用于**完整视觉方向**替换，允许在子页作用域定义本页自己的一套令牌与组件基调。

## 规则

- 完整令牌与组件基调只在**子页根元素作用域**定义并落到根继承链（如 `html:has(.ct-page)`），入口页与其余子页必须保持基线值。
- **禁止全局改 `:root`**：那会让入口页与其余五页一起变色，等于改共享视觉基线。
- **不改** `src/styles/base-v2.css` 的全局令牌名 / 数量 / 结构，不改 `BaseLayout` 与共享组件，不新增需外链的字体 / CDN / 遥测。
- 样式以同源外部 CSS 提供（Vite 产出到 `dist/_astro/`，`inlineStylesheets:'never'`）；页面零 `<style>` 块、`style=`、`on*=`、`javascript:`。
- 不变量不得削弱：正文与 muted 对比度 ≥ 4.5:1、焦点环 ≥ 3:1 且可见、严格 CSP 无例外、核心资源 gzip ≤ 200KB、入口卡 `href` 不变、入口页 / 1.0 目录 / 其余子页 git diff 为空。
- 装饰层（光带 / 星轨 / 呼吸光晕 / 网格）一律 `aria-hidden` + `pointer-events:none`，不承载语义、不遮挡正文、不接指针。
- `prefers-reduced-motion: reduce` 下所有装饰动画 `animation:none` 全降级，信息不丢失、不硬切断。
- **C 深空炽光专属**：辉光只限双轨轨道与临近开票倒计时，正文区不铺辉光；`blur(17px)` 多层辉光需 Lighthouse 掉帧复核；暖色 muted 在低亮度屏的可读性需走查。未被用户选中的候选（A 星轨流光 / B 冷银克制）不得回退进产物。

## 示例

```css
/* 好：完整令牌只在子页根作用域，入口页与其它子页无 .ct-page → 保持基线 */
html:has(.ct-page) {
  --bg: #0a0410;
  --text: #fff0fb;
  --muted: #c79ab8;
  --a1: #ff5fa2;
  --a2: #ffb457;
}
```
```css
/* 坏：全局改 :root，整站一起变 */
:root { --bg: #0a0410; --a1: #ff5fa2; }
```

## 例外

- 若产品要求整站换方向，那是新需求，另起决策；不得借「子页完整视觉主题」之名全局改色。
- `:has()` 不可用时，允许通过 `BaseLayout` 可选 prop 落 `<html>` 属性（主窗口串行改共享组件），仍不得退回全局 `:root`。
- 纯「一点小区别」应改用 `base.scoped-token-delta`，不用本标准（避免过度定义令牌）。

## 违反判定

- 全局 `:root` 被改 / 入口页或其余子页 git diff 非空 / 辉光铺到正文 / reduced-motion 仍动 / 未选中候选回退：`阻塞`，证据带 `标准:base.scoped-page-theme`，S5 直接回灌。
- 内联 / 外链 / 对比度下降 / 装饰层可交互 / gzip 超预算：`阻塞`，证据带 `标准:base.scoped-page-theme`。
