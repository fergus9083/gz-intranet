# 部署与恢复说明（软件追踪系统 / Intranet Nav）

本文件说明软件追踪系统在广州服务器（SSH alias `gz`，内网地址 `10.144.144.254`，主机名 `gz-server`）上的数据落盘规范、部署与恢复步骤。配套 nginx 配置源：`deploy/nginx/intranet-nav.conf`，数据样例在 `deploy/software-tracker/`。

> 访问地址（S7 实测，2026-12-16）：HTTP `http://10.144.144.254/`（80）；HTTPS `https://10.144.144.254:8443/` 或 `https://gz-server.tail91d850.ts.net:8443/`（8443，**不是 443**，服务器没有监听 443）。HTTP:80 当前直接提供站点，**不跳转 HTTPS**。
>
> 内网通道为 EasyTier（gz 的 `10.144.144.254` 在 `tun0`）；gz 上 Tailscale 服务未运行（`systemctl is-active tailscaled` → inactive，2026-12-16 实测）。历史文档里的 Tailscale 地址 `100.121.159.73` 已失效。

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

## 3. 安装 nginx 站点配置（含只读 alias）（S7）

站点配置源是 `deploy/nginx/intranet-nav.conf`（同一 server 内新旧两侧 + 数据 alias；监听 `10.144.144.254:80`、`10.144.144.254:8443 ssl` 与 `10.1.0.8:8443 ssl`；HTTPS 在 8443，不是 443）。软件追踪系统的只读 alias 段如下（与配置源逐字一致；deny 名单已在 S6/SEC-01 补齐）：

```nginx
location /software-tracker/data/ {
    alias /home/ubuntu/software-tracker/;
    allow all;
    location ~ (config\.json|\.md|\.conf|\.py|\.sh|\.log)$ { deny all; }
    try_files $uri =404;
}
```

安装 / 切换流程（完整顺序与 report-only 预演见 `deploy/nginx/csp-report-only.md`；**先部署新侧 `/var/www/base`，再切 nginx 配置**）。

> 不要为了更新这份配置而在 `/var/www/html` 里 `git pull`：那是旧侧站点根，部署流程不应写入旧侧（ADR 0003）。从开发机把钉死版本的配置传上去：

```bash
scp deploy/nginx/intranet-nav.conf gz:/tmp/intranet-nav.conf
ssh gz 'sudo install -m 0644 /tmp/intranet-nav.conf /etc/nginx/sites-available/intranet-nav && \
        sudo ln -sf /etc/nginx/sites-available/intranet-nav /etc/nginx/sites-enabled/intranet-nav && \
        sudo nginx -t && sudo systemctl reload nginx'
# reload 后行为异常时再 restart：sudo systemctl restart nginx
```

复核：

```bash
ssh gz 'sudo nginx -t'
ssh gz 'sudo systemctl is-active nginx'   # 期望 active
ssh gz 'sudo nginx -T 2>&1' | grep -E 'listen|server_name|root /var/www|alias /home/ubuntu/software-tracker'
```

配置源不含任何公网监听端口、公网域名或公网证书路径；只在内网地址上监听（EasyTier `10.144.144.254` 与内网网卡 `10.1.0.8`）。

### 3.1 内网内验证只读白名单

在同一内网（EasyTier）的设备上验证：`status.json` 与 `history.json` 返回 200；`config.json` 与 `监控执行日志.md` 返回 403。

> 若 `gz-server.tail91d850.ts.net` 不能解析（2026-12-16 实测 NXDOMAIN），把下面 URL 的主机名换成 `10.144.144.254`。证书只签了域名（无 IP SAN），用 IP 时 `curl -k` 可用，但浏览器会提示名称不匹配。

```bash
# 期望 200
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/status.json -o /dev/null -w '%{http_code}\n'
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/history.json -o /dev/null -w '%{http_code}\n'

# 期望 403
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/config.json -o /dev/null -w '%{http_code}\n'
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/监控执行日志.md -o /dev/null -w '%{http_code}\n'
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

1. 准备环境：安装 nginx；先恢复内网通道（EasyTier），确认 `ssh gz` 可免密登录（当前内网地址 `10.144.144.254`）、可免密 sudo。`gz-server.tail91d850.ts.net` 只是证书域名，当前不一定可解析（2026-12-16 实测 NXDOMAIN），以 IP 地址为准。
2. 拉取代码到旧侧网站根（**删除 `/var/www/html` 属破坏性操作，须发起人在场确认目录路径后执行**）：
   ```bash
   ssh gz 'sudo rm -rf /var/www/html && \
           sudo git clone https://github.com/fergus9083/intranet-nav.git /var/www/html'
   ```
   > 若目录已存在且只想更新，用 `ssh gz 'git -C /var/www/html pull'` 即可，不必删除。该 checkout 服务旧侧工具；新侧入口页不要从这里执行。
3. 证书（HTTPS 8443 需要）：现有证书在 `/etc/ssl/gz-server.tail91d850.ts.net.{crt,key}`（CN=`gz-server.tail91d850.ts.net`，到期 2027-03-13）。`tailscale cert` 依赖 Tailscale，而 gz 上 `tailscaled` 当前未运行；续期方案待确认 [VERIFY]，见 `deploy/证书续期.md`。HTTP:80 不依赖证书。
4. 按第 3 步安装 `deploy/nginx/intranet-nav.conf`，`sudo nginx -t && sudo systemctl reload nginx`（reload 异常时再 restart）。
5. 恢复新侧入口页（**先部署新侧，再切配置**）：开发机 `npm ci && npm run build && npm run check:dist` → `rsync -a --checksum dist/ gz:/home/ubuntu/intranet-nav-dist/` → `ssh gz 'sudo env DIST_DIR=/home/ubuntu/intranet-nav-dist /home/ubuntu/intranet-nav-deploy-scripts/deploy.sh'`。若 `/var/backups/intranet-nav-base/` 有备份，也可用 `rollback.sh <备份名>` 切回。
6. 按第 1 步重建 `/home/ubuntu/software-tracker/` 与权限。**追踪数据不在仓库中**，需发起人从私有备份恢复 `config.json`、`status.json`、`history.json`、`监控执行日志.md` 后按 1.2 设权限；按第 2 节迁入初始历史。
7. 按第 4 步重装 gz cron；按第 3.1 步复核只读白名单。
8. 公网复核：公网 IP 的 80/443 应超时/拒绝；nginx 只监听内网地址（`10.144.144.254` 与 `10.1.0.8`）。域名 `suishouyiji.icu` 的 A/AAAA 记录由发起人在域名商处理（本流程不代做 DNS 操作）。
9. 本机自动化保持 paused（若此前已暂停），不随恢复改动。

---

## 7. 基座入口页：新侧部署与回滚（T4）

本章只涉及入口页基座的构建产物。拓扑见 `docs/adr/0003-two-root-deployment-topology.md`：**旧侧 `/var/www/html` 零改动，新侧 `/var/www/base` 只放入口页产物**，由 `location = /` 与 `location ^~ /_astro/` 提供。

> **上线顺序：先部署新侧（7.2 的 `deploy.sh`），再安装 / 切换 nginx 配置（`deploy/nginx/csp-report-only.md` 第 3 节）。**
> 反向顺序会让 `/` 直接 404：新配置的 `location = /` 用 `try_files /index.html =404` 读 `/var/www/base/index.html`，首次部署前该文件不存在。切换配置前先确认 `ssh gz 'ls -l /var/www/base/index.html'` 存在。
>
> 访问地址：明文 HTTP `http://10.144.144.254`（80），HTTPS `https://10.144.144.254:8443` 或 `https://gz-server.tail91d850.ts.net:8443`（**8443，不是 443**）。

脚本（均在 `deploy/scripts/`）：

| 文件 | 作用 |
| --- | --- |
| `deploy.sh` | 备份当前新侧 → 同步 `dist/` → `nginx -t` → reload；失败自动回滚 |
| `rollback.sh` | 把新侧备份切回 `/var/www/base`，不涉及旧侧 |
| `_common.sh` | 两者共用的路径护栏、权限归一、nginx 校验、备份恢复 |
| `sandbox-test.sh` | 本地 `mktemp` 沙箱模拟部署 + 回滚 + 失败回滚 + 护栏 |

### 7.1 部署用户、路径与权限

| 项 | 值 |
| --- | --- |
| 部署用户 | 具备 sudo 的运维用户；脚本必须以 root 运行（`sudo deploy/scripts/deploy.sh`），因为新侧与备份都属于 root |
| 新侧站点根 | `/var/www/base`（部署/回滚**只写这里**） |
| 旧侧站点根 | `/var/www/html`（部署/回滚**从不写入**，也不对其使用 `rm -rf` / `--delete`） |
| 备份位置 | `/var/backups/intranet-nav-base/<YYYYmmdd-HHMMSS>/`；同级 `<备份>.info` 元数据；`latest` 符号链接指向最近一次备份。备份目录 root 所有、700，元数据 600 |
| 构建产物来源 | `DIST_DIR`，默认仓库根 `dist/`；gz 上通常先传到 `/home/ubuntu/intranet-nav-dist/` 再指定 |

权限与 S3-arch §2 一致：新旧两侧站点根都是 `root:root`，目录 `755`、文件 `644`；`www-data` 只通过 other 位读取，不能写。部署脚本只对新侧做一次权限归一（root 下 `chown -R root:root` + `chmod -R u=rwX,go=rX`），旧侧权限不动。

### 7.2 一条命令部署

构建在开发机完成，产物传到 gz 的非站点目录：

```bash
npm ci && npm run build && npm run check:dist
rsync -a --checksum dist/ gz:/home/ubuntu/intranet-nav-dist/
```

在 gz 上执行（脚本放在非站点目录；本次部署在 `/home/ubuntu/intranet-nav-deploy-scripts/`，是仓库 `deploy/scripts/` 的副本，`dist/` 不入库）。

先让脚本副本与钉死版本一致（回滚脚本本身也会影响故障处置）：

```bash
TAG=v0.1.0
rsync -a deploy/scripts/ gz:/home/ubuntu/intranet-nav-deploy-scripts/
ssh gz 'cd /home/ubuntu/intranet-nav-deploy-scripts && sha256sum *.sh' | sort > /tmp/remote.sha
(cd deploy/scripts && sha256sum *.sh) | sort > /tmp/local.sha
diff -u /tmp/local.sha /tmp/remote.sha   # 必须无输出
```

两份校验和必须逐行一致；不一致就不部署。然后执行：

```bash
ssh gz 'sudo env DIST_DIR=/home/ubuntu/intranet-nav-dist /home/ubuntu/intranet-nav-deploy-scripts/deploy.sh'
```

`deploy.sh` 依次执行：

1. 路径护栏：`BASE_ROOT` 不得与旧侧 `LEGACY_ROOT` 互相包含、不得是符号链接；`BACKUP_ROOT` 不得与新侧或旧侧重叠。
2. 备份当前新侧到 `BACKUP_ROOT/<时间戳>/`（新侧原本为空时记录 `EMPTY_BASE=1`），更新 `latest`。
3. `rsync -a --checksum --delete "$DIST_DIR"/ /var/www/base/`：`--delete` 的作用域仅限新侧。
4. 新侧权限归一。
5. `nginx -t` 通过后 `nginx -s reload`；若校验或 reload 失败，自动把本次备份切回新侧，并把 `latest` 指回上一份可用备份。

### 7.3 回滚（≤5 分钟）

```bash
# 回滚到最近一次备份
ssh gz 'sudo /home/ubuntu/intranet-nav-deploy-scripts/rollback.sh'

# 回滚到指定备份（BACKUP_ROOT 下的目录名或绝对路径）
ssh gz 'sudo /home/ubuntu/intranet-nav-deploy-scripts/rollback.sh 20261216-101500'
```

`rollback.sh` 从 `BACKUP_ROOT/latest`（或指定备份）用 rsync 切回 `/var/www/base`，再做 `nginx -t` + reload，并打印耗时（超过 300 秒告警）。静态产物只有入口页与哈希资源，恢复通常数秒，满足 5 分钟上限；旧侧 `/var/www/html` 全程不参与。

### 7.4 可覆盖的环境变量

| 变量 | 默认 | 用途 |
| --- | --- | --- |
| `DIST_DIR` | `<仓库根>/dist` | 构建产物目录 |
| `BASE_ROOT` | `/var/www/base` | 新侧站点根 |
| `BACKUP_ROOT` | `/var/backups/intranet-nav-base` | 新侧备份根 |
| `LEGACY_ROOT` | `/var/www/html` | 旧侧站点根；仅用于护栏比较，从不写入 |
| `NGINX_BIN` | `nginx` | nginx 可执行文件；`skip` 仅用于沙箱 |

非 root 运行时，只有同时覆盖 `BASE_ROOT` 与 `BACKUP_ROOT`（即沙箱模式）才允许继续，否则要求 sudo。

### 7.5 本地沙箱模拟结果（证据）

```bash
bash -n deploy/scripts/*.sh          # 无输出，语法通过
bash deploy/scripts/sandbox-test.sh  # 全部断言通过（数量以输出为准）
```

沙箱用 `mktemp -d` 建假的旧侧 `/var/www/html`、新侧 `/var/www/base`、`BACKUP_ROOT` 与 `dist/`，并用 mock `NGINX_BIN` 记录 `-t` / `-s reload`（不执行真实 nginx）。断言结果：

```text
== 1. 模拟部署 ==
PASS 新侧入口页被替换
PASS 新哈希资源已上线
PASS 新侧旧资源被 --delete 清理
PASS 旧侧目录零改动
PASS nginx -t 通过后才 reload
PASS 部署前新侧已备份
PASS 备份内容为部署前版本
== 2. 模拟回滚 ==
PASS 回滚恢复入口页
PASS 回滚恢复旧资源
PASS 回滚移除部署新增资源
PASS 回滚后旧侧仍零改动
== 2b. 回滚目标不能是备份根 ==
PASS 回滚目标为备份根时被拒绝
PASS latest 指向备份根自身时被拒绝
== 3. nginx -t 失败自动回滚 ==
PASS nginx -t 失败时 deploy.sh 返回非 0
PASS 失败部署已自动回滚
PASS latest 指回上一份可用备份
PASS 失败部署后旧侧仍零改动
== 4. 护栏：拒绝与旧侧重叠的 BASE_ROOT ==
PASS BASE_ROOT 与旧侧重叠时被拒绝
== 4b. 护栏：拒绝符号链接的新侧 ==
PASS BASE_ROOT 是符号链接时被拒绝
== 4c. 护栏：拒绝 BACKUP_ROOT 是旧侧祖先 ==
PASS BACKUP_ROOT 是旧侧祖先时被拒绝
== 5. 首次部署（新侧不存在）回滚为空基线 ==
PASS 首次部署上线
PASS 空基线回滚清空新侧
PASS 空基线回滚不动旧侧
== 6. 无备份时回滚报错 ==
PASS 无备份时 rollback.sh 返回非 0
== 7. 文档命令形态 ==
PASS DEPLOY.md 使用 sudo env DIST_DIR= 形式
PASS DEPLOY.md 无 sudo DIST_DIR= 形式

全部通过（上方为第 1–7 节节选；第 7b–19 节另覆盖 .. 路径护栏、DIST_DIR 链接、rsync 失败回滚、并发锁、rollback 失败恢复、用法注释、bash 3.2 下的失效锁清理与超时消息、备份 rsync 失败清理、rollback 备份完整性、文档 lint、data alias deny、失效锁并发与非 ASCII 变量名静态检查）
```

S7 在 gz（bash 5.3.9）上复跑同一脚本：114/114 通过（`S7-deploy.md` §6；当时的钉死树含一条条件式文档 lint）。root 下的两条 rsync 失败用例也在 gz 人工验证 PASS。断言数随脚本增长，以当次输出为准。

### 7.6 备份与恢复

| 备份对象 | 位置 | 说明 |
| --- | --- | --- |
| 新侧入口页 | `/var/backups/intranet-nav-base/<YYYYmmdd-HHMMSS>/`（同级 `.info`，`latest` 符号链接） | `deploy.sh` 每次部署前自动备份；`rollback.sh` 切回 |
| nginx 配置 | `/etc/nginx/backups/` | 手工备份；S7 的切换前配置为 `gz-intranet.pre-s7.20261216-212308` |
| 旧侧与工具数据 | 不在本流程内 | `/var/www/html` 与各工具数据目录由运维另备；本流程从不写入旧侧 |

恢复顺序：先确认 nginx 配置可用（`nginx -t`），再恢复新侧（`rollback.sh <备份名>`），最后按 `deploy/nginx/csp-report-only.md` §3.3 复核入口与六工具。备份会随时间累积且默认不自动清理；确认无用后由运维在 `BACKUP_ROOT` 内手工删除，不要在站点根内清理。

### 7.7 观察窗记录

切流后按中止阈值观察，至少每 5 分钟记一次、持续 30 分钟：

```bash
for i in $(seq 1 6); do
  printf '%s ' "$(date -Is)"
  curl -s -o /dev/null -w '%{http_code} %{time_total}s\n' http://10.144.144.254/
  sleep 300
done | tee -a /home/ubuntu/intranet-nav-observe.log
```

报告里没有这段序列时，写「观察窗：豁免」或「未抽样」，不写「已观察」。
