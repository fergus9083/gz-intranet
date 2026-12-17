# Data model / 数据模型

> **Type / 类型**: reference（字典式、精确）. **Readers / 读者**: contributors and operators who add tools or touch the nginx data aliases.
> One line: the base owns one TypeScript model (`Tool`) and exposes four read-only data aliases; the tool JSON schemas are owned by the tools, not by this repository.

本文件是参考手册：基座自己的数据模型只有一个 `Tool`，另外列出 nginx 提供的四个只读数据入口。各工具 JSON 的字段由工具自己维护，本仓库不定义。

## 1. `Tool`（入口页工具卡）

来源：`src/data/tools.ts`。规则：`docs/standards/base/tool-metadata.md`（ID `base.tool-metadata`）。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `id` | `string` | 是 | kebab-case，数组内唯一，与部署 URL 路径段一致 |
| `title` | `string` | 是 | 中文展示名 |
| `desc` | `string` | 是 | 一句中文说明 |
| `href` | `string` | 是 | 同源绝对路径（以 `/` 开头）；禁止相对路径、外链、`javascript:` |
| `status` | `'available' \| 'pending'` | 否 | 默认 `available` |

消费者：`src/pages/index.astro` → `ToolGrid.astro` → `ToolCard.astro`。页面不得另写卡片数据。

## 2. 只读数据入口（nginx alias）

配置源：`deploy/nginx/intranet-nav.conf`。四个 alias 各自带 deny 正则；路径必须在白名单内才返回 200。

| URL 前缀 | 服务器目录 | deny 正则（摘要） |
| --- | --- | --- |
| `/software-tracker/data/` | `/home/<user>/software-tracker/` | `config.json`、`.md`、`.conf`、`.py`、`.sh`、`.log` |
| `/concert-tracker/data/` | `/home/<user>/concert-tracker/` | `.py`、`.md`、`.conf`、`监控执行日志`、`.sh`、`.log` |
| `/go-quota/data/` | `/home/<user>/go-quota/` | `.py`、`.sh`、`.md`、`.conf`、`cron.log`、`key`、`config.json`、`.pyc`、`__pycache__` |
| `/ai-radar/data/` | `/home/<user>/ai-radar/export/` | `config.json`、`.md`、`.conf`、`.py`、`.sh`、`.log`、`key`、`.pyc` |

- 已知可读示例：`software-tracker/data/status.json`、`history.json`；`concert-tracker/data/status.json`、`history.json`、`artists.json`；`go-quota/data/status.json`、`history.json`、`usage.json`；`ai-radar/data/data.json`。
- 已知被拒示例：`software-tracker/data/config.json`、`judge.py`；`go-quota/data/key`。
- 实测（S7，2026-12-16）：上例 9 条接口 200，非接口文件 403/404。
- 各 JSON 的字段与语义由对应工具负责，本仓库不复制其 schema [VERIFY: 工具侧文档]。

## 3. 静态产物

`npm run build` 产出 4 个文件：2 个 HTML（`dist/index.html`、`dist/tool-skeleton/index.html`）、1 个 CSS（`dist/_astro/*.css`）与 1 个 JS（`dist/_astro/PointerOverlay*.js`，指针特效的外部同源模块）。构建门禁 `scripts/check-dist.mjs` 保证无内联、无外链、JS 无网络。

入口页核心资源（HTML + CSS + JS）gzip 合计 4,027 B；Lighthouse 移动端性能 / 可访问性 100 / 100（证据见 `docs/visual-verification.md`）。
