# 部署与恢复说明（软件追踪系统 / gz-intranet）

本文件说明软件追踪系统在广州服务器（SSH alias `gz`，Tailscale IP `100.121.159.73`，域名 `gz-server.tail91d850.ts.net`）上的数据落盘规范、部署与恢复步骤。配套模板：`deploy/nginx.conf.template`，数据样例在 `deploy/software-tracker/`。

本文件与数据样例、nginx 模板均**不含证书私钥与任何推送凭证**；Bark 凭证只以 gz 上 600 权限文件存在，经 `notify.sh` 调用，不写入任何文件、仓库、日志、网页或对话。

> 范围说明：第 1 节为 S3 要求的**数据落盘规范**；第 2 节起为 S5 补充的 nginx 只读 alias 安装、初始历史迁入、gz cron、本机自动化暂停/恢复，以及从仓库恢复的逆向步骤。
>
> 门禁：以下涉及 gz 数据/权限、nginx、cron、本机自动化与 git 的操作，均须发起人在场确认后执行（对应 S7/S8/S9）；本文件只给出可照做的步骤，不在本地阶段执行。

---

## 1. 数据落盘规范（S3）

追踪数据留在 gz 本地，不进公开仓库；也不放进公开仓库的 clone 目录 `/var/www/html`。所有数据文件位于 `/home/ubuntu/software-tracker/`。

### 1.1 目录：仅 ubuntu 可写

- 目录 `/home/ubuntu/software-tracker/`，**仅 `ubuntu` 用户可写**，属主 `ubuntu:ubuntu`。
- 其它用户不得写入；该目录不得置于 `/var/www/html`（公开仓库 clone）下。

在 gz 上创建目录（仅 ubuntu 可写，权限 700）：

```bash
ssh gz 'sudo -u ubuntu mkdir -p /home/ubuntu/software-tracker && sudo chown -R ubuntu:ubuntu /home/ubuntu/software-tracker && sudo chmod 700 /home/ubuntu/software-tracker'
```

### 1.2 文件权限（最小权限）

| 文件 | 权限 | 用途 | nginx 可见性 |
| --- | --- | --- | --- |
| `config.json` | 600 | 追踪清单，人工编辑，含判定口径 | 不暴露（403） |
| `监控执行日志.md` | 600 | 追加日志 | 不暴露（403） |
| `status.json` | 644 | 各软件最新状态 | 只读白名单（200） |
| `history.json` | 644 | 检查流水（通知详情） | 只读白名单（200） |

设置权限：

```bash
ssh gz 'chmod 600 /home/ubuntu/software-tracker/config.json /home/ubuntu/software-tracker/监控执行日志.md'
ssh gz 'chmod 644 /home/ubuntu/software-tracker/status.json /home/ubuntu/software-tracker/history.json'
```

复核：

```bash
ssh gz 'ls -l /home/ubuntu/software-tracker/'
# 期望：config.json、监控执行日志.md 为 -rw------- (600)
#       status.json、history.json     为 -rw-r--r--  (644)
```

### 1.3 原子写入：先写临时文件再替换

检查任务更新 `status.json` / `history.json` / `监控执行日志.md` 时，**必须先写临时文件再原子替换**，避免前端每 60 秒 fetch 时读到半截或不一致的文件。写入流程：同目录写临时文件 → 确认内容完整并设好权限 → `mv -f` 原子替换。`check.sh` 调用的 `judge.py` 已按此方式写入。

---

## 2. 迁入样例与初始历史（S7）

样例只用于评审与落地参照，**真实数据文件只在 gz 本地**；样例以 `.sample.json` 命名，不会被 `.gitignore` 排除规则误伤。

1. `config.sample.json` → gz 的 `config.json`（首版只 Rune 一条）。
2. `status.sample.json` → gz 的 `status.json`。
3. `history.sample.json` → gz 的 `history.json`（含 2026-12-13 22:17:41 +08:00 初始一条：未发布、`v0.0.0-dev-610`、推送 `HTTP:200 code:200`）。

从项目根 `deploy/software-tracker/` 迁入（在本地把 `.sample.json` 复制为正式名并 scp，或直接在 gz 上写）：

```bash
# 在项目根的 deploy/software-tracker/ 下准备三个正式文件（样例内容不变）
cp config.sample.json config.json
cp status.sample.json status.json
cp history.sample.json history.json
scp config.json status.json history.json gz:/home/ubuntu/software-tracker/

# 初始化追加日志（600），再按 1.2 设权限
ssh gz 'touch /home/ubuntu/software-tracker/监控执行日志.md'
ssh gz 'chmod 600 /home/ubuntu/software-tracker/config.json /home/ubuntu/software-tracker/监控执行日志.md'
ssh gz 'chmod 644 /home/ubuntu/software-tracker/status.json /home/ubuntu/software-tracker/history.json'
```

> 注意：正式数据文件绝不提交进公开仓库；提交前用 `git status` 与 `git check-ignore` 核对（见 `.gitignore`）。

---

## 3. 安装 nginx 只读 alias（S7）

在现有 `100.121.159.73:443` 的 server 块内新增只读 alias 段（逐字见 `deploy/nginx.conf.template`）：

```nginx
location /software-tracker/data/ {
    alias /home/ubuntu/software-tracker/;
    allow all;
    location ~ (config\.json|\.md|\.conf)$ { deny all; }
    try_files $uri =404;
}
```

安装模板为站点配置（只监听 Tailscale IP 的 443），停用旧配置，然后**校验并 restart**（用 restart 不用 reload，避免子项目一遇到过的旧配置未生效问题）：

```bash
ssh gz 'sudo cp /var/www/html/deploy/nginx.conf.template /etc/nginx/sites-available/gz-intranet && \
        sudo ln -sf /etc/nginx/sites-available/gz-intranet /etc/nginx/sites-enabled/gz-intranet && \
        sudo rm -f /etc/nginx/sites-enabled/guiyang && \
        sudo nginx -t && sudo systemctl restart nginx'
```

复核：

```bash
ssh gz 'sudo nginx -t'
ssh gz 'sudo systemctl is-active nginx'   # 期望 active
ssh gz 'sudo nginx -T 2>&1'               # 应含 listen 100.121.159.73:443 ssl; 与 location /software-tracker/data/、alias /home/ubuntu/software-tracker/
```

模板不含任何公网监听端口、公网域名或公网证书路径，只监听 Tailscale 地址。

### 3.1 tailnet 内验证只读白名单

在 tailnet 内验证：`status.json` 与 `history.json` 返回 200；`config.json` 与 `监控执行日志.md` 返回 403。

```bash
# 期望 200
curl -sk https://gz-server.tail91d850.ts.net/software-tracker/data/status.json -o /dev/null -w '%{http_code}\n'
curl -sk https://gz-server.tail91d850.ts.net/software-tracker/data/history.json -o /dev/null -w '%{http_code}\n'

# 期望 403
curl -sk https://gz-server.tail91d850.ts.net/software-tracker/data/config.json -o /dev/null -w '%{http_code}\n'
curl -sk https://gz-server.tail91d850.ts.net/software-tracker/data/监控执行日志.md -o /dev/null -w '%{http_code}\n'
```

---

## 4. 安装 gz cron（S7）

gz 侧每 3 天 09:00（Asia/Shanghai）执行检查任务。检查入口为 `/home/ubuntu/software-tracker/check.sh`（判定 → 原子写入 → 推送 → 自停），需与 `judge.py` 同目录部署。

用 `crontab -e` 加入（时区用 `CRON_TZ`，日志写到数据目录内的 `cron.log`，不进仓库）：

```cron
CRON_TZ=Asia/Shanghai
0 9 */3 * * /bin/bash /home/ubuntu/software-tracker/check.sh >> /home/ubuntu/software-tracker/cron.log 2>&1
```

复核：

```bash
ssh gz 'crontab -l'   # 应含 CRON_TZ=Asia/Shanghai 与 0 9 */3 * * ... check.sh
```

> 顺序：gz cron 必须先落地并**手动实跑通过**（见验收记录），再暂停本机自动化；暂停为 pause 不 delete，保留恢复路径。

---

## 5. 暂停本机自动化与恢复（S9）

本机自动化 `aut_26fc224d3001Kc1dE06i223p2j`（「Rune 稳定版 3 日监控」，cron `0 9 */3 * *`，`Asia/Shanghai`）的职责由 gz cron 接替。

暂停（**pause 不 delete**，保留全部配置与 runCount）：

```text
automation.pause({ id: "aut_26fc224d3001Kc1dE06i223p2j" })
```

复核暂停后状态：

```text
automation.list()
# 期望：status = paused，trigger/runCount 未被破坏，nextDueAt 仍在
```

恢复（万一 gz 调度失效，临时接回本机）：

```text
automation.resume({ id: "aut_26fc224d3001Kc1dE06i223p2j" })
automation.list()   # 复核 status 回到 active
```

约束：

- 不调用 `automation.delete`；任务目录 `~/Documents/opencode/tasks/2026-12-13-bark-rune-watch/` 保留归档，`tasks/CURRENT` 保持 `2026-12-13-bark-rune-watch` 不变。
- 只在 gz cron 首轮手动实跑通过后才暂停。

---

## 6. 从仓库恢复部署（逆向步骤 / 换机或误删后）

1. 准备环境：安装 nginx 与 Tailscale，确认 `ssh gz` 可免密登录、可免密 sudo，`gz-server.tail91d850.ts.net` 可解析。
2. 拉取代码到网站根（**删除 `/var/www/html` 属破坏性操作，须发起人在场确认目录路径后执行**）：
   ```bash
   ssh gz 'sudo rm -rf /var/www/html && \
           sudo git clone https://github.com/fergus9083/gz-intranet.git /var/www/html'
   ```
   > 若目录已存在且只想更新，用 `ssh gz 'git -C /var/www/html pull'` 即可，不必删除。
3. 签发 Tailscale HTTPS 证书（若尚未签发）：
   ```bash
   ssh gz 'cd /etc/ssl && sudo tailscale cert gz-server.tail91d850.ts.net'
   ```
4. 按第 3 步安装 `deploy/nginx.conf.template`，`sudo nginx -t && sudo systemctl restart nginx`（restart 不用 reload）。
5. 按第 1 步重建 `/home/ubuntu/software-tracker/` 与权限。**追踪数据不在仓库中**，需发起人从私有备份恢复 `config.json`、`status.json`、`history.json`、`监控执行日志.md` 后按 1.2 设权限；按第 2 节迁入初始历史。
6. 按第 4 步重装 gz cron；按第 3.1 步复核只读白名单。
7. 公网复核：公网 IP 的 80/443 应超时/拒绝；nginx 仍只监听 Tailscale 地址。域名 `suishouyiji.icu` 的 A/AAAA 记录由发起人在域名商处理（本流程不代做 DNS 操作）。
8. 本机自动化保持 paused（若此前已暂停），不随恢复改动。
