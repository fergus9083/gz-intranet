# 0003 部署拓扑：新旧两侧物理分离

- 状态：已确认（S3，用户 2026-12-16 明确要求「旧的一边、新的一边、互不干扰」）
- 日期：2026-12-16

## 背景

现网 nginx 以 `/var/www/html` 为唯一 `root`，六个旧工具与入口页混在同一目录，且旧工具页通过 `../assets/css/base.css` 共享样式；`/birthday/` 由代理片段提供，另有四个数据只读 alias（software-tracker / concert-tracker / go-quota / ai-radar）。新基座要产出新入口页与哈希资源，若直接把 `dist/` 合入 `/var/www/html`，有误覆盖旧工具或共享 CSS 的风险。

## 决策

采用**同一 nginx server 内两个物理根**：

- 旧侧 `/var/www/html` 保持默认 `root`，六个工具、`assets/css/base.css`、`/birthday/` 代理 include 与四个 data alias 全部不动。
- 新侧 `/var/www/base` 只放入口页构建产物，仅由 `location = /` 与 `location ^~ /_astro/` 提供。
- 部署与回滚只写新侧 `/var/www/base`，旧侧永不写入、永不被 `--delete` 覆盖。
- 入口页资源全部落在 `/_astro/**`，不放根级文件，避免误落到旧侧。

## 后果

- 正面：两侧部署、回滚、排障互不干扰；旧工具与数据 alias 零改动风险；用户访问路径不变，无感切换。
- 负面：nginx 多两个 location；部署脚本必须严格限定新侧路径，写错路径会破坏旧侧（故在 T4 验收中禁止对旧侧使用 `rm -rf` / `--delete`）。
- 中性：`/var/www/base` 权限对齐旧侧（`root:root 755`、`www-data` 只读）；HTTP:80 行为保持现状。S7 实测（2026-12-16）：`http://10.144.144.254/` 直接 200 提供站点，不跳转 HTTPS（HTTPS 只在 8443，没有 443），现状保留。

## 被否决的选项

- **混合部署（dist/ rsync 合入 /var/www/html）**：旧侧与新产物同目录，误删风险高，不满足「互不干扰」。
- **public/ 复制（旧工具搬入仓库随构建产出）**：改仓库布局、复制工具数据，超出本 run 范围。
- **两个独立 server / 端口**：会让入口页链接换 host / 端口，徒增复杂度；用户要的是同一站点内两侧隔离。
