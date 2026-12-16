# 工具卡元数据（Tool）

- ID：`base.tool-metadata`
- 适用：`src/data/tools.ts`；S4 起所有入口页工具卡与「接入新工具」场景
- 状态：有效

## 规则

- 入口页展示的工具只有**一个数据源**：`src/data/tools.ts` 的 `Tool[]`；不得在页面里另写卡片数据。
- 每条 `Tool` 必须含：`id`、`title`、`desc`、`href`；`status` 可选，默认 `available`。
  - `id`：kebab-case，与部署 URL 路径段一致，且在本数组内唯一。
  - `title` / `desc`：中文字符串。
  - `href`：**同源绝对路径**，以 `/` 开头，指向已部署工具（如 `/go-quota/`）；不得外链、不得 `javascript:`。
  - `status`：`available` | `pending`。
- 新增工具：只加一条 `Tool`（需要独立页面时才加 `src/pages/*.astro`）；共享组件与基座核心不改。

## 示例

```ts
// 好：字段齐全、同源绝对路径
{ id: "go-quota", title: "Go 额度", desc: "查看 Go 相关额度与用量状态。", href: "/go-quota/" }

// 坏：相对路径、外链、缺 desc
{ id: "GoQuota", href: "go-quota/", url: "https://example.com" }
```

## 例外

- 工具骨架示例页（`src/pages/tool-skeleton.astro`）不读取 `Tool[]`，它只演示共享组件复用，不算数据源。

## 违反判定

- 默认：S5 记 `应修`，证据带 `标准:base.tool-metadata`。
- `href` 外链 / `javascript:` 或重复 `id`：`阻塞`（破坏严格 CSP 与链接验收），S5 直接回灌。
