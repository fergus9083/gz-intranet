# 指针装饰特效（pointer effects）

- ID：`base.pointer-effects`
- 适用：入口页与后续任何带指针装饰特效的基座页面；`src/scripts/pointer-*`、`src/styles/effects.css`
- 状态：有效

## 规则

- 特效只作装饰：容器 `aria-hidden="true"`、`pointer-events: none`，且不得承载任何只有特效里才有的信息。
- 档位只有三种，写在 `<html data-pointer="…">`：
  - `full`：`(hover: hover) and (pointer: fine)` 且未要求减少动态；四层（显影、聚光、准星、读数）可用。
  - `touch`：粗指针或 `(hover: none)`；默认只留静态光栅，不挂 `pointermove`。
  - `reduced`：`prefers-reduced-motion: reduce`；**优先于** `touch`，只留静态光栅。
- 只有 `full` 显示特效层；`touch` / `reduced` / 无 JS 时必须完全隐藏。
- 指针位置只写 `:root` 的 `--mx` / `--my`（px），用 CSSOM `element.style.setProperty()`；禁止在标记里写 `style=`，禁止动态创建 `<style>`。
- 每帧最多一次写入：`pointermove` 用 `{ passive: true }` 记下最后坐标，`requestAnimationFrame` 合并；帧内不读布局。
- 显影层用固定尺寸图层 + `transform` 平移，不改全屏 mask 位置；准星用 `transform`，不用 `top` / `left` 改布局。
- 读数用等宽数字（`font-variant-numeric: tabular-nums`），避免宽度抖动。
- 媒体查询变化要实时生效：监听 `change`，切到非 `full` 时移除监听并清掉自定义属性。
- 特效脚本不得发起网络请求、写存储或读 cookie。

## 示例

```js
// 好：CSSOM 写入，不是 inline style
root.dataset.pointer = profile;
root.style.setProperty('--mx', `${x}px`);
root.style.setProperty('--my', `${y}px`);
```

```html
<!-- 坏：style= 属性会被严格 CSP 与 check:dist 拦截 -->
<div class="pointer-reveal" style="--mx: 120px"></div>
```

## 例外

- 无。静态页面没有指针特效时不建空的特效层。

## 违反判定

- 标记里出现 `style=` / `<style>` / `on*=`：`阻塞`（严格 CSP），S5 直接回灌。
- 特效脚本出现网络请求或外链：`阻塞`（零外链），S5 直接回灌。
- 特效承载信息、遮挡正文或改变工具链接：`阻塞`（边界规则 10）。
- 档位判定错误或触屏仍挂监听：默认 `应修`，证据带 `标准:base.pointer-effects`。
