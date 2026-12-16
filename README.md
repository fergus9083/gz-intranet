# gz-intranet · 内网导航基座

仅通过 Tailscale 内网访问的个人导航站基座：入口页列出六个工具，共享同一套页头、页脚与「深空仪表台 · 单点信号」视觉。基座用 Astro 7.5.2 构建纯静态 MPA，生产由 nginx 直出，零客户端运行时、严格 CSP、产物零内联零外链。

- 访问：仅 tailnet 内设备可达。明文 HTTP：`http://10.144.144.254`（80）；HTTPS：`https://10.144.144.254:8443` 或 `https://gz-server.tail91d850.ts.net:8443`（8443，不是 443）。
- 六个工具：密码生成器、软件追踪、生日提醒、演唱会行程、Go 额度、AI 雷达。
- 旧工具页面仍在旧侧 `/var/www/html`；基座只负责入口页与共享层，不重做各工具业务。

---

## 1. 开发

### 环境要求

- Node **≥ 22.23.4**（`package.json` 的 `engines`；本机验证用 24.24.0），npm 随 Node 提供。
- 用 npm：仓库只提交 `package-lock.json`，不要混用其它包管理器。

### 安装与本地运行

```bash
npm ci        # 按 lockfile 安装
npm run dev   # Astro 开发服务器（热更新）
npm run preview  # 预览已构建的 dist/
```

### 目录结构

```text
src/
├── pages/          路由与页面组合：index.astro（入口页）、tool-skeleton.astro（新工具模板）
├── layouts/        BaseLayout.astro（<head>、共享页头页脚、引入 base-v2.css）
├── components/     SiteHeader / SiteFooter / ToolGrid / ToolCard
├── data/tools.ts   入口页工具卡的唯一数据源
└── styles/base-v2.css  新基座样式与设计令牌
scripts/check-dist.mjs  构建产物门禁（零内联、零外链）
deploy/                 nginx 配置、部署/回滚脚本、DEPLOY.md
docs/                   ADR、标准、接入指南、验收记录
```

### 开发约定

- 页面只做路由与组合；共享层不含任何单个工具的业务逻辑。
- 样式写在 `src/styles/base-v2.css`（或组件内普通 CSS）；不写内联 `style=`、不引外部字体或 CDN。
- 工具卡数据只改 `src/data/tools.ts`，规则见 `docs/standards/base/tool-metadata.md`。
- 旧侧 `assets/css/base.css` 保持不动；新样式另起 `base-v2.css`。

---

## 2. 构建

```bash
npm ci
npm run build      # astro build → dist/
npm run check:dist # 构建产物门禁
npm test           # check-dist 自身的单元测试
```

- `astro.config.mjs`：`output: 'static'`、`build.inlineStylesheets: 'never'`、`vite.build.assetsInlineLimit: 0`、`assetsDir: '_astro'`。样式一律输出为文件，资源落在 `/_astro/`。
- `npm run check:dist` 扫描 `dist/` 下的 HTML/CSS，命中任一项即失败：`<style>` 块、无 `src` 的 `<script>`、`on*=`、`style=`、`javascript:`、`http(s)://` 外链、CSS 外部 `url()` / `@import`。目录不存在时返回 2。
- 产物是纯静态文件，不需要常驻 Node / SSR 服务。

---

## 3. 部署

### 拓扑：新旧两侧物理分离

同一 nginx server 内两个物理根（见 `docs/adr/0003-two-root-deployment-topology.md`）：

| 侧 | 根路径 | 提供内容 |
| --- | --- | --- |
| 新侧 | `/var/www/base` | 只放入口页构建产物；仅由 `location = /` 与 `location ^~ /_astro/` 提供 |
| 旧侧 | `/var/www/html` | 六个旧工具、`assets/css/base.css`、`/birthday/` 代理与四个数据 alias；部署/回滚**从不写入** |

### 部署用户与权限

- 部署用户：具备 sudo 的运维用户；脚本必须以 root 运行（`sudo deploy/scripts/deploy.sh`）。
- 两侧站点根均为 `root:root`，目录 `755`、文件 `644`；nginx 工作进程 `www-data` 只读，不能写。
- 备份位置：`/var/backups/gz-intranet-base/<YYYYmmdd-HHMMSS>/`，同级 `<备份>.info` 元数据，`latest` 指向最近一次备份。

### nginx 配置

- 配置源：`deploy/nginx/gz-intranet.conf`（严格 CSP、安全头、两侧拓扑）。
- 上线、CSP report-only 预演与配置回滚：`deploy/nginx/csp-report-only.md`。

### 一条命令部署

> **上线顺序：先部署新侧 `/var/www/base`（下面的 `deploy.sh`），再切换 nginx 配置（`deploy/nginx/csp-report-only.md` 第 3 节）。** 反向顺序会让 `/` 404（新配置的 `location = /` 直接读 `/var/www/base/index.html`）。

在开发机构建并传输产物到 gz 的非站点目录：

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ gz:/home/ubuntu/gz-base-dist/
```

在 gz 上（仓库 checkout 处）执行：

```bash
ssh gz 'sudo env DIST_DIR=/home/ubuntu/gz-base-dist /path/to/repo/deploy/scripts/deploy.sh'
```

`deploy.sh` 依次：路径护栏 → 备份当前新侧 → `rsync dist/` 到新侧 → 权限归一 → `nginx -t` 通过后 reload；校验或 reload 失败会自动回滚本次部署。完整步骤、可覆盖环境变量（`DIST_DIR` / `BASE_ROOT` / `BACKUP_ROOT` / `LEGACY_ROOT` / `NGINX_BIN`）见 `deploy/DEPLOY.md` 第 7 节。

---

## 4. 回滚

```bash
# 回滚到最近一次备份
ssh gz 'sudo /path/to/repo/deploy/scripts/rollback.sh'

# 回滚到指定备份（备份目录名或绝对路径）
ssh gz 'sudo /path/to/repo/deploy/scripts/rollback.sh 20261216-101500'
```

- 只把新侧 `/var/www/base` 切回备份，再做 `nginx -t` + reload；旧侧全程不参与。
- 静态产物体积小，通常数秒完成，要求 ≤5 分钟（脚本打印耗时，超时告警）。
- 备份默认不自动清理；确认无用后由运维在 `/var/backups/gz-intranet-base/` 内手工删除，不要在站点根内清理。
- 本地演练（不碰真实目录与 nginx）：

```bash
bash -n deploy/scripts/*.sh
bash deploy/scripts/sandbox-test.sh
```

---

## 5. 接入新工具

先判断属于哪种情况：

1. **工具页已存在**（例如旧侧已有 `/foo/`）：只改 `src/data/tools.ts`，加一条 `Tool`，入口页即出现新卡。
2. **工具还没有页面**：复制 `src/pages/tool-skeleton.astro` 为 `src/pages/<slug>.astro` 做页面，再登记 `tools.ts`；若该页要由新侧提供，还需在 nginx 配置里把该路径映射到 `/var/www/base`。

- 标准：`docs/standards/base/tool-metadata.md`——`src/data/tools.ts` 的 `Tool[]` 是唯一数据源；`id` 为 kebab-case、唯一且与路径段一致；`href` 为同源绝对路径。
- 模板：`src/pages/tool-skeleton.astro`（复用 `BaseLayout` + 共享页头页脚）。
- 可执行步骤、字段示例、样式位置与自检清单：`docs/how-to-add-a-tool.md`。
- 接入通常不需要改 `BaseLayout`、共享组件或 `base-v2.css` 的令牌。

---

## 相关文档

- `deploy/DEPLOY.md`：部署、回滚、旧工具运维与恢复步骤。
- `deploy/nginx/csp-report-only.md`：nginx 上线 / CSP 预演 / 回滚。
- `docs/standards/base/tool-metadata.md`：工具卡元数据标准。
- `docs/how-to-add-a-tool.md`：接入新工具指南。
- `docs/adr/`：架构决策记录（Astro 基座、CSP 策略、两侧部署拓扑）。
- `docs/visual-verification.md`、`docs/screenshots/`：视觉与可访问性验收。
