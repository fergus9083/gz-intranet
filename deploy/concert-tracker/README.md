# 演唱会行程跟踪 · 部署与运维手册

- 适用项目：`广州服务器内网化改造/演唱会行程跟踪`
- 目标项目根目录：`/Users/<user>/Documents/opencode/广州服务器内网化改造/演唱会行程跟踪`
- 公开仓库根：`/Users/<user>/Documents/opencode/广州服务器内网化改造`（远端 `fergus9083/gz-intranet`）
- 服务器入口：`ssh <host>` → `<old-server-ip>`（用户 `ubuntu`，免密 sudo）
- 站点：`https://<server-hostname>/`（仅 Tailscale 内网可达，nginx 只监听 Tailnet IP 的 443）
- 规格来源：`立项书.md`（字段定义、决策 D1–D26、验收标准）

> 阅读顺序建议：上线看第 2、3 节；日常维护看第 4 节；加关注对象看第 5 节；出故障看第 6、7 节；动手前先看第 8 节。

---

## 1. 项目与文件清单

### 1.1 本项目目录（仓库与交付物）

| 路径 | 作用 |
| --- | --- |
| `立项书.md` | 唯一立项文件：需求、字段定义、决策记录（D1–D26）、验收标准 |
| `data/artists.json` | 15 位关注对象的种子清单（真实清单的初始版本） |
| `data/status.json` | 当前状态种子（`events` 为空） |
| `data/history.json` | 变更历史种子（`events` 为空） |
| `deploy/commit.py` | 原子写 JSON 工具：stdin 输入，`os.replace` 落盘，`history.json` 自动裁剪 180 天 |
| `deploy/backup.sh` | 每日备份与 7 份轮转脚本 |
| `deploy/nginx-location.conf` | nginx 只读 alias 片段（插入站点配置） |
| `deploy/nav-card.html` | 导航页第四张卡片片段 |
| `deploy/gitignore.append` | 追加到仓库 `.gitignore` 的规则 |
| `deploy/README.md` | 本手册 |
| `concert-tracker/index.html`、`app.js` | 追踪页（开售/演出双时间轴 + 变更流水） |
| `concert-tracker/following.html`、`following.js` | 关注列表页（只读） |
| `automation/采集提示词.md` | 定时采集会话的完整提示词 |
| `tests/run-tests.sh`、`tests/fixtures/` | `commit.py` 回归测试与夹具 |
| `记录/*.md` | 仓库落地、服务器部署、自动化启用、端到端验收记录 |

### 1.2 运行时数据（gz 本地，绝不入库）

| 路径 | 作用 |
| --- | --- |
| `/home/<user>/concert-tracker/artists.json` | 关注清单（页面只读展示） |
| `/home/<user>/concert-tracker/status.json` | 当前场次状态、`last_check_at`、`last_error` |
| `/home/<user>/concert-tracker/history.json` | 变更/推送历史，保留 180 天 |
| `/home/<user>/concert-tracker/commit.py` | 原子写工具（与仓库副本一致） |
| `/home/<user>/concert-tracker/backup.sh` | 备份脚本（与仓库副本一致） |
| `/home/<user>/concert-tracker/监控执行日志.md` | 采集/写回/推送错误详情（600） |
| `/home/<user>/concert-tracker/backup.log` | 每日备份 cron 输出 |
| `/home/<user>/upgrade-backup/` | 备份归档目录（tar.gz + sha256，保留 7 份） |

### 1.3 页面入口

- 导航页：`https://<server-hostname>/`
- 追踪页：`https://<server-hostname>/concert-tracker/`
- 关注列表：`https://<server-hostname>/concert-tracker/following.html`
- 只读数据：`https://<server-hostname>/concert-tracker/data/{artists,status,history}.json`

---

## 2. 部署映射

### 2.1 项目文件 → 本地仓库路径 → gz 路径与权限

| 项目内文件 | 本地仓库路径（`gz-intranet`） | gz 上的路径与权限 |
| --- | --- | --- |
| `concert-tracker/index.html`、`app.js`、`following.html`、`following.js` | `concert-tracker/` | `/var/www/html/concert-tracker/`（root:root，644，公开静态文件） |
| `deploy/commit.py`、`deploy/backup.sh`、`deploy/README.md` | `deploy/concert-tracker/` | `/home/<user>/concert-tracker/commit.py`、`/home/<user>/concert-tracker/backup.sh`（ubuntu:ubuntu，755）；`README.md` 只留在仓库，不上服务器 |
| `data/artists.json`、`data/status.json`、`data/history.json`（真实数据，不入库） | 无（`.gitignore` 排除） | `/home/<user>/concert-tracker/{artists,status,history}.json`（ubuntu:ubuntu，644） |
| `deploy/nginx-location.conf` | 追加进 `deploy/nginx.conf.template` | `/etc/nginx/sites-available/gz-intranet`（root:root，644） |
| `deploy/nav-card.html` | 插入 `index.html` 的 `.card-grid` | `/var/www/html/index.html`（root:root，644） |
| `deploy/gitignore.append` | 追加到 `.gitignore` | 不部署 |
| 运行日志（运行时生成） | 不入库 | `/home/<user>/concert-tracker/监控执行日志.md`（ubuntu:ubuntu，600）；`/home/<user>/concert-tracker/backup.log` |
| 数据目录 | 无 | `/home/<user>/concert-tracker/`（ubuntu:ubuntu，**751**，见 2.2） |
| 备份目录 | 无 | `/home/<user>/upgrade-backup/`（tar.gz + sha256，保留 7 份） |

### 2.2 目录权限裁定：751（不是 750）

- `立项书.md` §8 步骤 1 给的命令是 `-m 750`；**本手册与部署记录统一裁定为 751**。
- 理由：nginx worker 以 `www-data` 运行，而 `/home/<user>` 本身是 751（others 可穿越）。若数据目录是 750，`www-data` 连进入目录都不行，`/concert-tracker/data/*.json` 会全部 403，关注列表页与追踪页都会空白。
- 751 = `drwxr-x--x`：属主（ubuntu）可读写列目录，others 只能穿越、不能列目录；配合 JSON 644，nginx 只能按已知文件名读取，无法枚举目录内容。
- 脚本、日志另有 nginx 的 `deny` 规则（`\.py|\.md|\.conf|监控执行日志`）拦截，实测 `commit.py` 与 `监控执行日志.md` 返回 403。
- 该裁定必须写进部署记录（`记录/服务器部署记录.md`）与验收记录，注明「立项书写 750、实际 751 及原因」。

### 2.3 访问控制

- 整站仅 Tailscale 内网可达，Tailscale 即鉴权层，没有网页登录或写入接口。
- `/concert-tracker/data/` 是只读 alias；`artists.json` / `status.json` / `history.json` 可读，脚本、日志、`.md`、`.conf` 一律 403。
- 前端是纯静态页，只 fetch 上述 JSON，不提供任何增删改控件。

---

## 3. 一次性部署步骤

> 前提：本机 `gh auth status` 已登录 `fergus9083`；`ssh <host>` 免密；服务器 Python 3.14.8；`/var/www/html` 是 `fergus9083/gz-intranet` 的克隆（属主 root，所以必须 `sudo git`）。
> 顺序不可颠倒：先记录回滚点，再建数据目录，再前端/nginx，最后 cron。

### 3.1 记录回滚点

```bash
ssh <host> 'sudo install -d -m 700 /root/concert-tracker-predeploy'
ssh <host> 'sudo cp -a /etc/nginx/sites-available/gz-intranet /root/concert-tracker-predeploy/gz-intranet.nginx.bak'
ssh <host> 'sudo cp -a /var/www/html/index.html /root/concert-tracker-predeploy/index.html.bak'
ssh <host> 'sudo ls -l /root/concert-tracker-predeploy/'
```

### 3.2 创建数据目录与权限（751）

```bash
ssh <host> 'sudo install -d -o ubuntu -g ubuntu -m 751 /home/<user>/concert-tracker'
ssh <host> 'sudo install -o ubuntu -g ubuntu -m 644 /dev/null /home/<user>/concert-tracker/artists.json /home/<user>/concert-tracker/status.json /home/<user>/concert-tracker/history.json'
ssh <host> 'sudo install -o ubuntu -g ubuntu -m 755 /dev/null /home/<user>/concert-tracker/commit.py /home/<user>/concert-tracker/backup.sh'
ssh <host> 'sudo install -o ubuntu -g ubuntu -m 600 /dev/null /home/<user>/concert-tracker/监控执行日志.md'
ssh <host> 'ls -ld /home/<user>/concert-tracker && stat -c "%a %n" /home/<user>/concert-tracker/*'
```

期望：目录 `drwxr-x--x`（751）；三个 JSON 644；`commit.py`、`backup.sh` 755；`监控执行日志.md` 600。

> 注意：`install ... /dev/null <文件>` 会清空已存在的文件。若目录已存在且含真实数据，先 `sudo cp -a /home/<user>/concert-tracker /root/concert-tracker-backup-$(date +%F)` 备份，不要直接覆盖。

### 3.3 写入种子数据（15 位 `artists.json`）

```bash
ssh <host> 'cat > /home/<user>/concert-tracker/artists.json' < data/artists.json
ssh <host> 'cat > /home/<user>/concert-tracker/status.json' < data/status.json
ssh <host> 'cat > /home/<user>/concert-tracker/history.json' < data/history.json
ssh <host> 'python3 -m json.tool /home/<user>/concert-tracker/artists.json >/dev/null'
ssh <host> 'python3 -c "import json;print(len(json.load(open(\"/home/<user>/concert-tracker/artists.json\"))[\"artists\"]))"'
```

最后一条应输出 `15`。这种直接重定向只允许在首次部署、前端尚未上线时使用；上线之后所有数据变更必须走 `commit.py` 原子写，禁止 `cp` 覆盖正在被页面读取的 JSON。

### 3.4 安装 `commit.py` / `backup.sh`

```bash
ssh <host> 'cat > /home/<user>/concert-tracker/commit.py' < deploy/commit.py
ssh <host> 'cat > /home/<user>/concert-tracker/backup.sh' < deploy/backup.sh
ssh <host> 'chmod 755 /home/<user>/concert-tracker/commit.py /home/<user>/concert-tracker/backup.sh'
ssh <host> 'python3 -m py_compile /home/<user>/concert-tracker/commit.py && bash -n /home/<user>/concert-tracker/backup.sh && echo SCRIPTS-OK'
```

### 3.5 nginx 只读 alias

在服务器上编辑站点配置：

```bash
ssh <host>
sudo nano /etc/nginx/sites-available/gz-intranet
```

把 `deploy/nginx-location.conf` 的整段插入 server 块内、`/software-tracker/data/` 段之后：

```nginx
# 演唱会行程跟踪：gz 本地数据只读映射（Tailnet 用户可读）
location /concert-tracker/data/ {
    alias /home/<user>/concert-tracker/;
    allow all;
    location ~ (\.py|\.md|\.conf|监控执行日志)$ { deny all; }
    try_files $uri =404;
}
```

然后：

```bash
sudo nginx -t && sudo systemctl reload nginx
exit
```

若嵌套 regex 导致 `nginx -t` 失败，可改为 server 级独立 deny location，但必须保持「JSON 200、`commit.py`/日志 403」的结果，并在部署记录中说明。始终用 reload，不用 restart。

### 3.6 导航卡

在本地仓库编辑 `index.html`，把 `deploy/nav-card.html` 粘到 `.card-grid` 现有三张卡之后（class 按真实页面适配），然后按文件路径提交并推送：

```bash
git -C /Users/<user>/Documents/opencode/广州服务器内网化改造 add index.html concert-tracker deploy/concert-tracker
git -C /Users/<user>/Documents/opencode/广州服务器内网化改造 commit -m "feat(concert-tracker): 新增演唱会行程跟踪板块"
git -C /Users/<user>/Documents/opencode/广州服务器内网化改造 push origin main
```

禁止 `git add -A` / `git add .`，不要提交 `data/`、`tests/`、`automation/`、`记录/` 或其他板块的未跟踪文件。

### 3.7 服务器拉取前端与 deploy 文件

```bash
ssh <host> 'sudo git -C /var/www/html pull'
ssh <host> 'sudo git -C /var/www/html status --short'
```

第二条应无输出。

### 3.8 备份 cron（每日 03:15）

保留 `CRON_TZ=Asia/Shanghai` 与所有现有行，只追加一行：

```bash
ssh <host> 'crontab -l > /tmp/ct-cron.bak'
ssh <host> 'head -1 /tmp/ct-cron.bak'
ssh <host> 'grep -q "concert-tracker/backup.sh" /tmp/ct-cron.bak || (echo "15 3 * * * /bin/bash /home/<user>/concert-tracker/backup.sh >> /home/<user>/concert-tracker/backup.log 2>&1" >> /tmp/ct-cron.bak && crontab /tmp/ct-cron.bak)'
ssh <host> 'crontab -l | grep -c "concert-tracker/backup.sh"'
ssh <host> 'crontab -l | grep -c "software-tracker/check.sh"'
```

期望：第一行为 `CRON_TZ=Asia/Shanghai`；备份任务计数为 1；软件追踪任务仍为 1（不受影响）。备份落在 `/home/<user>/upgrade-backup/`，保留 7 份。

### 3.9 上线验收（机器可验证部分）

```bash
ssh <host> 'ls -ld /home/<user>/concert-tracker'
ssh <host> 'stat -c "%a %n" /home/<user>/concert-tracker/*'
ssh <host> 'sudo nginx -t'
for f in artists status history; do curl -sS -o /dev/null -w "%{http_code}\n" "https://<server-hostname>/concert-tracker/data/$f.json"; done
curl -sS -o /dev/null -w '%{http_code}\n' https://<server-hostname>/concert-tracker/data/commit.py
curl -sS -o /dev/null -w '%{http_code}\n' https://<server-hostname>/concert-tracker/data/监控执行日志.md
curl -sS https://<server-hostname>/ | grep -c 'concert-tracker/'
```

期望：三行 `200`；`commit.py` 与日志 `403`；导航页含 `concert-tracker/`。最后在 iPhone Tailnet 上打开导航页、追踪页、关注列表页人工确认。

---

## 4. 日常运维

### 4.1 采集与推送节奏

- 本机 automation `concert-tracker-collect`：每天 **09:00、21:00（Asia/Shanghai）** 各跑一次，prompt 为 `automation/采集提示词.md` 全文。
- **周日 09:00** 那轮在实时推送之外，额外发一条周报（汇总本周全部 `new`/`changed` 场次）。
- 推送只在数据落盘成功后执行：`ssh <host> '/home/<user>/bark-notify/notify.sh "演唱会行程" "<正文>"'`；正文含艺人 + 城市 + 场地 + 开售时间 + 演出时间 + 官宣原文链接。
- **失败重试**：`history.json` 中 `push_status` 为 `pending`/`failed` 的条目，下次运行先重试；推送失败不回滚已落盘数据。查询失败记 `failed` 事件并单独推一条告警，同时在 `status.json` 的 `last_error` 写摘要。

### 4.2 日志与数据位置

| 位置 | 内容 | 权限 |
| --- | --- | --- |
| `/home/<user>/concert-tracker/监控执行日志.md` | 采集/写回/推送错误详情（追加） | 600 |
| `/home/<user>/concert-tracker/backup.log` | 每日备份 cron 输出 | ubuntu |
| `/home/<user>/concert-tracker/history.json` | 变更流水，自动保留 180 天 | 644 |
| `/home/<user>/concert-tracker/status.json` | 当前状态、`last_check_at`、`last_error` | 644 |
| `/home/<user>/upgrade-backup/` | 每日 03:15 备份的 tar.gz + sha256，保留 7 份 | — |

### 4.3 日常检查命令

```bash
ssh <host> 'tail -n 50 /home/<user>/concert-tracker/监控执行日志.md'
ssh <host> 'tail -n 20 /home/<user>/concert-tracker/backup.log'
ssh <host> 'ls -lt /home/<user>/upgrade-backup/ | head -n 10'
ssh <host> 'python3 -m json.tool /home/<user>/concert-tracker/status.json >/dev/null && echo STATUS-OK'
ssh <host> 'crontab -l'
```

### 4.4 数据保留

- `history.json` 由 `commit.py` 在每次写回时裁剪到 180 天（D23）。
- 备份只保留最近 7 份 tar 包及对应 `.sha256`，由 `backup.sh` 自动轮转。
- `status.json` 只存当前状态，不做历史累积。

---

## 5. 新增关注名单 SOP

> 触发：发起人报出一个新名字（原话即可），或发现清单漏人。
> 原则（D18）：先**联网**核实，再写库；`input_name` 永远保留发起人原话；不猜、不编造 `source_urls`。

### 5.1 操作步骤

1. **联网核实**：搜索「名字 + 歌手/组合 + 官方 / 演唱会 / 官宣」，确认官方原名（英文/日文/韩文写法）、常用别名、旧名、团体还是个人、是否另有 solo 活动。优先官方站点、官方社媒主页、维基百科、权威媒体。
2. **查重**：先读当前清单 `ssh <host> 'cat /home/<user>/concert-tracker/artists.json'`，与现有条目的 `name`、`aliases`、`input_name` 比对；同一对象不重复添加（团体与成员按 D19 各自独立）。
3. **组装条目**：更新 `artists.json` 中该条的 `name`、`aliases`、`group_or_solo`、`notes`、`added_at`、`source_urls`；`input_name` 保留原话；`id` 用小写 slug；`status` 为 `active`。
4. **原子写回**：把「完整清单 + 一条 history」作为一个 JSON 载荷交给 `commit.py`（先落盘）：
   ```bash
   ssh <host> 'python3 /home/<user>/concert-tracker/commit.py' < payload.json
   ```
   载荷形如：
   ```json
   {
     "artists": { "version": 1, "updated_at": "2026-12-14T20:00:00+08:00", "artists": [ /* 全量，不是只放新条目 */ ] },
     "history": { "version": 1, "events": [
       { "timestamp": "2026-12-14T20:00:00+08:00", "event_type": "new", "key": "新对象", "before": null, "after": { "name": "……" }, "source_url": "https://……", "push_status": "pending", "note": "新增关注对象" }
     ] }
   }
   ```
5. **在 `history.json` 记 `new`**：上面载荷里的 `event_type: "new"` 即这条记录；不要手工编辑 JSON。
6. **验证**：刷新 `following.html`，确认新条目出现在表格中（原名、别名、团体/个人、添加日期、来源链接）；再确认 `artists.json` 仍是合法 JSON：
   ```bash
   ssh <host> 'python3 -m json.tool /home/<user>/concert-tracker/artists.json >/dev/null && echo ARTISTS-OK'
   ```

### 5.2 字段对照

| 字段 | 写什么 |
| --- | --- |
| `input_name` | 发起人原话，永不改写 |
| `name` | 联网核实后的官方原名 |
| `aliases` | 常用别名/旧名/外文写法，后续采集的检索关键词 |
| `group_or_solo` | 团体 / 个人 / 团体成员 + solo |
| `notes` | 补充说明（本名、成员、solo 情况等） |
| `added_at` | 添加时间（ISO 8601，带 +08:00） |
| `source_urls` | 核实来源的公开链接，至少 1 条，不能编造 |
| `status` | `active` 或 `paused` |

### 5.3 禁止

- 不凭印象填 `name`/`aliases`，必须先联网核实。
- 不删除旧条目、不改 `input_name`、不把真实凭据写进任何 JSON。
- 不用编辑器或 `cp` 直接改线上 JSON，必须经 `commit.py`。

---

## 6. 排障

### 6.1 数据 JSON 返回 403

- 检查目录与文件权限：
  ```bash
  ssh <host> 'ls -ld /home/<user>/concert-tracker && stat -c "%a %n" /home/<user>/concert-tracker/*'
  ```
- 目录必须是 751（`drwxr-x--x`），JSON 必须 644；750 会让 `www-data` 无法进入。
- 检查 nginx alias 是否指向 `/home/<user>/concert-tracker/`，且没有多余的 `deny` 匹配到 `.json`。

### 6.2 `commit.py` 或日志返回 403（这是预期）

脚本、日志、`.md`、`.conf` 被 nginx 的 `deny` 规则拦截，403 是正确结果。若它们变成 200，立即检查 location 的 deny 规则。

### 6.3 nginx 配置错误

```bash
ssh <host> 'sudo nginx -t'
ssh <host> 'sudo systemctl reload nginx'
```

- `nginx -t` 报错时不要 reload，先按提示修 `/etc/nginx/sites-available/gz-intranet`。
- 常见原因：location 嵌套 regex 写法、缺少分号、alias 末尾少 `/`。
- 兜底：把 regex deny 改成 server 级独立 location，保持「JSON 200、脚本 403」。

### 6.4 页面 404 或空白

- `curl -sS https://<server-hostname>/concert-tracker/ | head` 看前端文件是否存在。
- `ssh <host> 'sudo git -C /var/www/html pull'` 重新拉取。
- `curl -sS -o /dev/null -w '%{http_code}\n' https://<server-hostname>/concert-tracker/data/status.json` 检查数据。
- 页面每 60 秒刷新；`Cache-Control no-cache` 在 server 级已配置，必要时 iPhone Safari 强制刷新。

### 6.5 `git pull` 报 dubious ownership

`/var/www/html` 属主是 root，必须带 sudo：

```bash
ssh <host> 'sudo git -C /var/www/html pull'
```

### 6.6 `commit.py` 失败

- 退出码 1：stdin 不是合法 JSON，或结构不符（缺 `version`/列表字段）。
- 退出码 2：出现未知键（只允许 `artists`/`status`/`history`），或 IO/权限错误。
- 用 `python3 -m json.tool < payload.json` 先在本地校验；确认以 `ubuntu` 身份运行、目标文件可写。
- 写失败不会留下 `.tmp-*`，旧文件保持不变。

### 6.7 Bark 推送收不到

- 手动测试（不要打印或读取 token 文件）：
  ```bash
  ssh <host> '/home/<user>/bark-notify/notify.sh "演唱会行程" "测试：推送链路正常"'
  ```
- 检查 iPhone 通知权限与网络；确认 `notify.sh` 存在且可执行。
- 推送失败只记 `history.push_status` 与日志，不回滚数据；下次运行会重试。

### 6.8 备份没有生成

```bash
ssh <host> 'crontab -l | grep concert-tracker'
ssh <host> 'bash /home/<user>/concert-tracker/backup.sh'
ssh <host> 'tail -n 50 /home/<user>/concert-tracker/backup.log'
```

- 确认 crontab 首行仍是 `CRON_TZ=Asia/Shanghai`。
- 手动执行成功而 cron 不跑，检查磁盘空间与 cron 服务。

### 6.9 JSON 损坏或误删

从 `/home/<user>/upgrade-backup/` 取最近的 tar.gz，解包后校验 `.sha256`，再用 `commit.py` 写回；不要直接覆盖。

---

## 7. 回滚

按影响面从小到大执行，每步都可单独停止。

### 7.1 nginx

```bash
ssh <host> 'sudo cp -a /root/concert-tracker-predeploy/gz-intranet.nginx.bak /etc/nginx/sites-available/gz-intranet'
ssh <host> 'sudo nginx -t && sudo systemctl reload nginx'
```

用 reload，不用 restart。

### 7.2 前端

- 本地仓库撤销第四张卡片与 `concert-tracker/` 目录，提交 revert 并推送。
- 服务器：`ssh <host> 'sudo git -C /var/www/html pull'`。
- 如需立刻恢复旧首页：`ssh <host> 'sudo cp -a /root/concert-tracker-predeploy/index.html.bak /var/www/html/index.html'`。

### 7.3 数据

- 先备份：`ssh <host> 'sudo cp -a /home/<user>/concert-tracker /root/concert-tracker-data-backup-$(date +%F)'`
- 再删除新增目录：`ssh <host> 'sudo rm -rf /home/<user>/concert-tracker'`
- `/home/<user>/upgrade-backup/` 中的历史备份保留，不删除。

### 7.4 自动化与备份任务

- 在本机 automation 工具中**暂停** `concert-tracker-collect`，不要删除，保留恢复路径。
- 服务器 crontab 中注释掉备份行（保留原文）：
  ```bash
  ssh <host> 'crontab -l | sed "s|^15 3 \* \* \* /bin/bash /home/<user>/concert-tracker/backup.sh|# &|" | crontab -'
  ```

### 7.5 不动的东西

- `/home/<user>/bark-notify/` 与其 token 文件保持原样，不删除、不修改。
- UFW 与端口全程未改，无需回滚。
- `birthday` 与 `software-tracker` 的 nginx 段、cron、页面一律不动。

---

## 8. 安全边界

- 只走**公开新闻**与官方公开账号页；不登录任何票务平台、不带 cookie、不使用账号。
- 不抢票、不下单、不做自动化购票。
- 不录入传闻/爆料，不推送 `confidence: unknown` 的条目。
- 新闻没写的字段填「未披露」，不猜票价、平台、场地。
- 不泄露 Bark 或 GitHub 的凭据：token 只在 600 权限文件或钥匙串里，文档、聊天、argv、日志、仓库一律不出现真值；本手册也不写任何 token。
- 不新开监听端口，不改 UFW，不申请新证书。
- 不动 `birthday` 与 `software-tracker` 的配置、cron 和页面。
- 线上 JSON 只允许经 `commit.py` 原子写，不允许网页写入接口或直接覆盖。
- 增删关注对象只走第 5 节 SOP，不在网页端操作。
