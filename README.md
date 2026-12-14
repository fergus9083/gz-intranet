# gz-intranet · 广州服务器内网导航站（含软件追踪系统）

> 仅通过 Tailscale 内网访问的个人导航站。板块一「密码生成器」；板块二「软件追踪系统」——盯住 `anomalyco/opencode-rune` 桌面稳定版的发布状态，并通过 gz 上已有的 Bark 通知中心推送到 iPhone。

## 1. 业务定位与用途

把广州服务器改造为**仅 Tailscale 内网可访问**的个人内容入口；本次在已上线的框架下新建「软件追踪系统」业务，不是服务器老化改造或搬迁。

- 导航首页有两张卡片：「密码生成器」（子项目一，原样保留）与「软件追踪」（本次新增）。
- 「软件追踪」提供"追踪清单 + 通知提醒详情"的管理列表：展示正在追踪的软件及每次检查的通知结果，只读、无增删改。
- 判定以确定性规则为主（GitHub Releases / Tags / `stable.json`）；规则无法判定时由本机 AI 深度调研并把结论写回 gz 数据文件。
- gz 每 3 天 09:00（Asia/Shanghai）检查一次；无论"已发布 / 未发布 / 查询失败"都推送通知（"就算没有稳定版出来，你也要告诉我"）。
- 鉴权由 Tailscale 承担：只有加入同一 tailnet 的设备（如 iPhone、Mac）能访问；公网 80/443 已收口不可达。
- 追踪数据留在 gz 本地 `/home/ubuntu/software-tracker/`，不进公开仓库；前端通过 nginx 只读映射读取静态 JSON。

访问地址（需在 tailnet 内）：

- 导航首页：<https://gz-server.tail91d850.ts.net/>
- 软件追踪管理列表：<https://gz-server.tail91d850.ts.net/software-tracker/>
- 只读数据：<https://gz-server.tail91d850.ts.net/software-tracker/data/status.json> 与 `/history.json`

公开仓库：<https://github.com/fergus9083/gz-intranet>

## 2. 追踪清单配置说明（`config.json`）

清单是 gz 上一份人工可编辑的 JSON（`/home/ubuntu/software-tracker/config.json`，权限 600，不通过 nginx 暴露），管理列表只读展示。首版只放 Rune 一条，后续手工增删。样例见 `deploy/software-tracker/config.sample.json`。

| 字段 | 含义 | 首版值 |
| --- | --- | --- |
| `version` | 配置格式版本 | `1` |
| `software[].id` | 软件标识 | `opencode-rune` |
| `software[].name` | 展示名 | `OpenCode Rune（桌面端）` |
| `software[].repo` | 判定所查仓库 | `anomalyco/opencode-rune` |
| `software[].tracking_target` | 追踪目标 | `桌面稳定版` |
| `software[].judge.rule` | 判定口径（文本） | 见第 3 节 |
| `software[].judge.fallback` | 规则失败时兜底 | `ai_research` |
| `software[].notify.channel` | 通知渠道 | `bark` |
| `software[].notify.script` | 推送脚本路径 | `/home/ubuntu/bark-notify/notify.sh` |
| `software[].status` | `active` / `done` | `active` |

`config.json` **不含任何推送凭证或密钥**；命中稳定版并推送成功后，对应软件会被标记 `done`，不再参与后续检查，其他软件不受影响。

## 3. 判定口径

确定性规则（主路径，写死口径）：主仓 `anomalyco/opencode` 出现**非 prerelease** 的 `v2.6.0` 或更高版本，**且** `anomalyco/opencode-rune` 发布非 `dev-*` 标签或 `stable.json` 上线，判定为「已发布」；否则为「未发布」。

- **AI 兜底**：规则无法判定的情况（典型是"稳定版是否已开始灰度"这类非标准信号），由本机 AI 深度调研并将结论写回 gz 数据文件；写回内容须带证据链接与判定时间（见 `deploy/software-tracker/ai_fallback.md`）。
- **查询失败**：任一数据源查询失败不得静默跳过，记为 `query_failed` 并推送告警；多源交叉核验降低漏判。
- **自停条件**：判定「已发布」且推送成功后，该软件标记 `done`，不再参与后续检查；其他软件不受影响。

## 4. 管理列表使用说明

1. 在 tailnet 内用浏览器打开 <https://gz-server.tail91d850.ts.net/>，点击「软件追踪」卡片进入 <https://gz-server.tail91d850.ts.net/software-tracker/>。
2. **追踪软件区**：一张表格，每软件一行，字段＝展示名、追踪目标、当前状态（追踪中 / 已命中 / 查询失败）、最新版本号、最近检查时间、判定依据摘要；首版仅一行「OpenCode Rune（桌面端）」。无增删改按钮。
3. **通知详情区**：按检查时间倒序的流水表格，字段＝检查时间、软件名、判定结果、版本号、下载或依据链接、推送是否成功、判定依据摘要；初始一条为 2026-12-13 22:17:41 +08:00 的「未发布」记录。
4. **刷新**：页面每 60 秒用相对路径 fetch `data/status.json` 与 `data/history.json`；数据未就绪或 fetch 失败时显示可读错误并保留上次渲染，不静默失败。
5. **本地预览**：直接以 `file://` 打开 `software-tracker/index.html` 仅作预览；静态 JSON 的 fetch 需要安全上下文，正式功能请经 Tailscale HTTPS 打开。

页面响应式居中，表格在窄屏可横向滚动，文字与最小高度适配 iPhone Safari；不提供任何写入接口。

## 5. 通知渠道与凭证约束

- 渠道：沿用 gz 已实测的 `/home/ubuntu/bark-notify/notify.sh` 与现有 Bark 凭证，不新建服务、不改手机设置。
- 触发：每次检查都推送，覆盖三种分支——已发布（版本+下载/依据链接）、未发布（仍未发布，最新 `dev-XXX`）、查询失败（告警）；灰度存疑走 AI 兜底时也会推送告警。
- 凭证约束：Bark 凭证只以 gz 上 600 权限文件存在，经 `notify.sh` 从该文件读取后调用官方推送接口；不写进脚本、日志、JSON、网页或仓库，不回显。
- 失败处理：推送失败记入日志并在下次检查重试推送；判定结果已在推送前落盘，不会因推送失败丢失。
- 凭证不到位时须发起人在自己终端处理；任何环节都不得把凭证写入文件、仓库或对话。

## 6. 目录结构

```
<gz-intranet 仓库根>/
├── index.html                  导航页（两张卡片：密码生成器 + 软件追踪）
├── assets/css/base.css         共享样式（唯一一份，两个板块共用）
├── password-generator/         子项目一（不动）
├── software-tracker/           子项目二前端（纯静态）
│   ├── index.html              管理列表结构（软件区 + 详情区）
│   └── app.js                  每 60 秒 fetch 两个只读 JSON、渲染、错误提示；无写入
├── deploy/                     部署模板与恢复说明（不含私钥/凭证）
│   ├── nginx.conf.template     nginx 配置模板（含软件追踪只读 alias 段）
│   ├── DEPLOY.md               部署与从仓库恢复步骤
│   └── software-tracker/       判定/通知脚本与数据样例
│       ├── check.sh            cron 入口：判定 → 原子写入 → 推送 → 自停
│       ├── judge.py            确定性规则 + AI 兜底标记 + 原子写回
│       ├── ai_fallback.md      AI 兜底回写操作说明
│       ├── config.sample.json  追踪清单样例
│       ├── status.sample.json  最新状态样例
│       └── history.sample.json 初始历史样例（仅一条）
├── .gitignore                  排除个人内容、证书、密钥与真实数据/日志
├── README.md                   本文档
├── HANDOFF.md                  决策与交接记录
└── 立项书.md                    需求与验收文档
```

真实数据文件 `config.json` / `status.json` / `history.json` / `监控执行日志.md` 只在 gz 本地 `/home/ubuntu/software-tracker/`，不在仓库中；样例以 `.sample.json` 命名不受 `.gitignore` 排除规则影响。

## 7. 从仓库恢复部署步骤

适用于新机器或误删后的恢复（个人数据不在仓库中，需另行从私有备份恢复）：

1. 安装 nginx 与 Tailscale，确认 `ssh gz` 可免密登录、可免密 sudo，`gz-server.tail91d850.ts.net` 可解析。
2. 拉取代码到网站根（删除 `/var/www/html` 属破坏性操作，须发起人在场确认目录路径后执行；若目录已存在改用 `git -C /var/www/html pull`）：
   ```bash
   ssh gz 'sudo rm -rf /var/www/html && \
           sudo git clone https://github.com/fergus9083/gz-intranet.git /var/www/html'
   ```
3. 签发证书（若尚未签发）：`ssh gz 'cd /etc/ssl && sudo tailscale cert gz-server.tail91d850.ts.net'`。
4. 安装 `deploy/nginx.conf.template`：`sudo nginx -t && sudo systemctl restart nginx`（用 restart 不用 reload）。
5. 重建 `/home/ubuntu/software-tracker/` 与权限（600/644），从私有备份恢复四个数据文件；按 `deploy/DEPLOY.md` 迁入初始历史。
6. 重装 gz cron `0 9 */3 * *`（`CRON_TZ=Asia/Shanghai`）；tailnet 内复核 `status.json` / `history.json` 返回 200，`config.json` / 日志返回 403。
7. 公网复核 80/443 不可达，nginx 仍只监听 Tailscale 地址；本机自动化保持 paused。

完整逐步命令见 `deploy/DEPLOY.md`。

## 8. 与本机自动化的关系

- 源自动化 `aut_26fc224d3001Kc1dE06i223p2j`（「Rune 稳定版 3 日监控」，cron `0 9 */3 * *`，`Asia/Shanghai`）是追踪任务的原始载体，首轮为手动执行、`runCount=0`，尚未触发。
- 新系统把定时调度、数据落盘、通知发送与确定性判定迁到 gz cron；本机自动化在 gz 首轮实跑通过后**暂停不删除**（`automation.pause`），保留恢复路径（`automation.resume`），其职责由 gz 调度接替。
- 原任务目录 `~/Documents/opencode/tasks/2026-12-13-bark-rune-watch/` 保留归档，`tasks/CURRENT` 保持 `2026-12-13-bark-rune-watch` 不变。
- 顺序：gz cron 先落地并手动实跑通过，再暂停本机自动化；不删除、不改 `CURRENT`。

## 9. 数据来源与免责声明

- 版本与发布状态信息来自 GitHub（`anomalyco/opencode`、`anomalyco/opencode-rune` 的 Releases / Tags 与 `stable.json`），变化快；判定依据仅为自动化辅助，**下载前请复核官方发布页与校验信息**。
- 官方发布口径：`docs/releasing.md` 写明 "dev is the only desktop channel. There is no stable channel."；首版追踪时最新版本为 `v0.0.0-dev-610`，`stable.json` 返回 404。
- 上游 PR `anomalyco/opencode#70557` 仍 open（"Hold merge until v2.6.0 Rune rollout begins."，灰度 5% → 100%）；灰度估算非官方承诺。
- 本系统不下载安装包、不做自动升级；成品效果没有保证，请谨慎使用。
