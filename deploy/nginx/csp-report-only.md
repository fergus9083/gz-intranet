# CSP report-only 预演与上线 / 回滚流程（T3）

配套配置源：`deploy/nginx/intranet-nav.conf`。本文只给可照做的步骤，**不在本地执行**：本机没有 nginx、没有 sudo、也没有服务器访问权，全部服务器操作留到 S7 由发起人在场执行。

> **状态（S8 同步，2026-12-18）**：S7 已按本文完成上线、report-only 预演与回滚演练，现网配置已生效；§6 待验证表已回填实测结果。S8 按权威计划 `S4-evidence/csp-acceptance-plan.md` 纠正 S5-F01：`/password-generator/` 的 `unsafe-inline` 例外已移除，该路径走严格 CSP（ADR 0005）；`/concert-tracker/` 的历史豁免亦已按 S4/S7 收敛移除、现走严格 CSP（S9 同步）。本文保留为下次变更的可执行流程。

范围：同一 nginx server 内新旧两侧拓扑 + `map $uri $csp` 分级 CSP + 安全头 + `/_astro/` 长缓存。配置只引用证书路径，不含证书内容或私钥。

---

## 1. 配置要点（复核用）

| 项目 | 值 |
| --- | --- |
| 默认 root | `/var/www/html`（旧侧，六个工具、`assets/css/base.css`、birthday include、四个 data alias 不动） |
| 新侧 root | `/var/www/base`，由 `location = /`、`location ^~ /_astro/` 与 `location ^~ /password-generator/` 提供 |
| 基座 CSP | `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'` |
| 旧路径豁免 | 仅 `/go-quota/` 保留 `style-src 'unsafe-inline'`；`script-src` 一律不放宽。`/concert-tracker/` 的历史豁免已按 S4/S7 收敛移除，`/password-generator/` 的例外已按 ADR 0005 / S7 移除，两路径均走 default 严格策略（S9/S8 同步） |
| `/ai-radar/`、`/software-tracker/` | 不设例外，强制严格策略；上线前按第 2 节预演 |
| `/birthday/` | 不新增豁免；`onsubmit` 是既有缺陷，只在 report-only 中记录 |
| `/_astro/` | `Cache-Control: public, max-age=31536000, immutable`（该 location 内重复了全套安全头，避免 `add_header` 继承丢失） |
| HTTP:80 | 保持现状，**不新增盲跳 HTTPS**（HTTPS 在 8443 非 443）。S7 实测：80 直接 200 提供站点，不重定向；现状保留 |
| HSTS | **S10 起不发送**：当前没有 443 监听，HSTS 只会把 `http://host:80` 升级到打不开的 443。将来加 443 server 块时再在该块单独发送（S7 曾按现状保留，已由 S10 决策取代） |

> 访问地址以实际 `listen` 为准（`deploy/nginx/intranet-nav.conf`）：明文 HTTP 用 `http://<server-ip>`（80），HTTPS 用 `https://<server-ip>:8443` 或 `https://<server-hostname>:8443`（8443，**不是** 443）。下文所有 curl / 浏览器地址都按此端口书写。

> `location = /` 用 `try_files /index.html =404` 而不是 `index`：`index` 会内部跳转到 `/index.html`，重新匹配 `location /` 而落回旧侧 root。

---

## 2. report-only 预演（上线前）

目的：在**不影响现网**的前提下，先观察 `/ai-radar/`、`/software-tracker/`（以及 `/birthday/`）在严格策略下会不会被拦截。report-only 策略不执行拦截，只把违规写进浏览器控制台。

### 2.1 临时补丁

在 `<host>` 上编辑 `/etc/nginx/sites-available/intranet-nav`（现网文件），在 http 上下文（文件顶部、任何 `server` 块之外）加入：

```nginx
# 临时：CSP report-only 预演，预演结束后删除
map $uri $csp_report_only {
    default "";
    ~^/ai-radar/         "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'";
    ~^/software-tracker/ "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'";
}
```

并在 `server { ... }` 内、其它 `add_header` 旁加入：

```nginx
add_header Content-Security-Policy-Report-Only $csp_report_only always;
```

`$csp_report_only` 为空时 nginx 不发送该响应头，所以不会影响其它路径。

> 已知盲区：`/birthday/` 的 include 内各 location 自带 `add_header`（含 CSP），server 级的 Report-Only 头在这些 location 不会继承；S7 对 `/birthday/` 的「零违规」不构成 report-only 证据。`onsubmit` 缺陷留 S10。

### 2.2 校验并生效

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 2.3 采集

在 tailnet 内的浏览器打开并操作：

- `https://<server-hostname>:8443/ai-radar/`：列表、筛选、图表等主要交互；
- `https://<server-hostname>:8443/software-tracker/`：列表、详情；
- `https://<server-hostname>:8443/birthday/`：只观察、记录。

打开 DevTools Console，筛选 `Content Security Policy` / `Refused to`，记录 `blockedURI`、`violatedDirective`、来源页面。没有 report endpoint，报告只存在于浏览器控制台；如需留档，把控制台文本贴进 S7 验收记录（不要建日志文件进仓库）。

### 2.4 判定

- `/ai-radar/`、`/software-tracker/`：**无违规**才切强制；有违规先定位页面源码，修页面或补逐条豁免并在 ADR/验收记录里写明原因与迁移计划。
- `/birthday/`：`onsubmit` 的内联事件处理器预计会被 `script-src` 拦截，这是**既有缺陷**，只记录，**不为它放宽 `script-src`**。
- 预演结束后**删除** 2.1 的两段临时内容，确认文件与仓库配置源一致（或直接进入第 3 节覆盖安装）。

S7 实测（2026-12-16）：`/ai-radar/`（7 个视图切换 + 刷新）与 `/software-tracker/`（打开详情）零违规；`/birthday/` 只打开页面、未提交表单，且由于上述盲区不能作为证据。采集通路用注入探针自检过（能记录 `info` 级违规），不是采集失效。

---

## 3. 上线（切换为强制策略）

> **部署顺序：先部署 /var/www/base，再切换 nginx 配置。**
> 新配置的 `location = /` 用 `try_files /index.html =404` 直接读 `/var/www/base/index.html`；首次上线时该目录还不存在（当前 `<host>` 上就没有）。若先切配置，`/` 会从现在的 200 立刻变成 404，直到新侧部署完成。
> 正确顺序：
>
> 1. 先按 `deploy/DEPLOY.md` 第 7 节部署新侧产物：`sudo env DIST_DIR=... deploy/scripts/deploy.sh`；
> 2. 确认 `ls /var/www/base/index.html` 存在；
> 3. 再执行下面的 3.1 / 3.2 / 3.3 切换 nginx 配置。
>
> 反向顺序（先切配置、后部署）会让入口页 `/` 404；若已切错，按第 4 节回滚配置，或立即补部署新侧。

### 3.1 备份与清场

`sites-enabled/*` 会被 nginx 通配 include，**`.bak` 文件留在该目录会被当成第二个 server 块**，因此备份不能留在 `sites-enabled`，也不能放在会被 include 的目录。

```bash
sudo mkdir -p /etc/nginx/backups

# 若 sites-enabled 下存在 .bak：移出（不要只改扩展名留在原目录）
if [ -e /etc/nginx/sites-enabled/intranet-nav.bak.2026-12-16 ]; then
  sudo mv /etc/nginx/sites-enabled/intranet-nav.bak.2026-12-16 \
          /etc/nginx/backups/gz-intranet.sites-enabled.bak.2026-12-16
fi

# 现网配置备份：放 /etc/nginx/backups（不会被 include），带时间戳
sudo cp -a /etc/nginx/sites-available/intranet-nav \
            /etc/nginx/backups/gz-intranet.pre-change.$(date +%Y%m%d-%H%M%S)
ls -l /etc/nginx/backups/
```

S7 实际留档：切换前配置 `gz-intranet.pre-s7.20261216-212308`、report-only 预演补丁 `gz-intranet.report-only-rehearsal.20261216-212626`、原 `.bak` 文件 `gz-intranet.sites-enabled.bak.2026-12-16`。

### 3.2 安装与校验

配置源是仓库里的 `deploy/nginx/intranet-nav.conf`。**不要**在 `<host>` 的旧侧 checkout（`/var/www/html`）里 `git pull` 来取这份配置：旧侧是站点根，部署流程不应写入旧侧（ADR 0003），而且该 checkout 可能落后于复核版本。直接从开发机把钉死版本的配置传上去：

```bash
scp deploy/nginx/intranet-nav.conf <host>:/tmp/intranet-nav.conf
```

安装并校验（安装后核对两侧 sha256 一致）：

```bash
# 开发机
scp deploy/nginx/intranet-nav.conf <host>:/tmp/intranet-nav.conf
shasum -a 256 deploy/nginx/intranet-nav.conf

# `<host>`（ssh <host> 后执行）
sudo install -m 0644 /tmp/intranet-nav.conf /etc/nginx/sites-available/intranet-nav
sudo ln -sf /etc/nginx/sites-available/intranet-nav /etc/nginx/sites-enabled/intranet-nav
ls -l /etc/nginx/sites-enabled/          # 只应有 intranet-nav，无 .bak
sudo nginx -t                           # 必须通过才能继续
sha256sum /etc/nginx/sites-available/intranet-nav
```

### 3.3 生效与复核

```bash
sudo systemctl reload nginx
# reload 未生效或异常时改用：sudo systemctl restart nginx
sudo systemctl is-active nginx
```

内网内复核（在任一内网设备执行；若域名不可解析，把 `<server-hostname>` 换成 `<server-ip>`。证书只签了域名、无 IP SAN，用 IP 时 `curl -k` 可用，浏览器会提示名称不匹配）：

```bash
# 入口页与哈希资源走新侧
curl -skI https://<server-hostname>:8443/ | grep -iE 'content-security-policy|cache-control|x-frame|x-content|referrer|strict-transport'
curl -skI https://<server-hostname>:8443/_astro/<实际文件名>.css | grep -i cache-control   # 期望 immutable

# 旧侧行为不变
curl -skI https://<server-hostname>:8443/assets/css/base.css | head -1    # 200
curl -skI https://<server-hostname>:8443/password-generator/ | grep -i content-security-policy   # 严格策略：无 unsafe-inline；同源脚本 200（ADR 0005 / S7）
curl -skI https://<server-hostname>:8443/ai-radar/ | grep -i content-security-policy             # 严格，无 unsafe-inline
curl -skI https://<server-hostname>:8443/software-tracker/ | grep -i content-security-policy    # 严格，无 unsafe-inline
curl -skI https://<server-hostname>:8443/go-quota/ | grep -i content-security-policy             # 含 style-src 'unsafe-inline'

# data alias 白名单/黑名单仍生效
curl -sk https://<server-hostname>:8443/software-tracker/data/status.json -o /dev/null -w '%{http_code}\n'  # 200
curl -sk https://<server-hostname>:8443/software-tracker/data/config.json -o /dev/null -w '%{http_code}\n'  # 403

# HTTP:80 只记录现状，不作为本次变更项
curl -sI http://<server-ip>/ | head -5
```

S7 实测（2026-12-16，`<host>`，全部符合）：入口 200 且安全头齐全（CSP/X-Frame/X-Content/Referrer/HSTS/Cache-Control）；`/_astro/*.css` 为 `immutable`；旧侧 `assets/css/base.css` 200；CSP 严格路径与唯一 `style-src` 豁免（`/go-quota/`）逐条符合；`/concert-tracker/` 与 `/password-generator/` 均为严格 CSP、无 `unsafe-inline`；`software-tracker/data/status.json` 200、`config.json` 403；HTTP:80 直接 200、**不跳转** HTTPS。

---

## 4. 回滚

在清理备份之前，任何一步失败都可回滚。配置回滚（用 §3.1 的切换前备份；S7 实际为 `/etc/nginx/backups/gz-intranet.pre-s7.20261216-212308`）：

```bash
ls -l /etc/nginx/backups/                         # 选一份 gz-intranet.pre-* 备份
sudo install -m 0644 /etc/nginx/backups/gz-intranet.pre-s7.20261216-212308 \
                    /etc/nginx/sites-available/intranet-nav
sudo nginx -t && sudo systemctl reload nginx
```

回滚只涉及配置文件；新侧 `/var/www/base` 与旧侧 `/var/www/html` 都未被本次配置改动。若新侧内容本身有问题，用 `deploy/DEPLOY.md` §7.3 的 `rollback.sh` 单独回滚内容。

---

## 5. 清理

验收通过（第 3.3 节全部符合预期）后再删除不再需要的回滚副本。注意 `gz-intranet.pre-s7.*` 是配置回滚的最后一层保险，确认不再需要前不要删：

```bash
ls -l /etc/nginx/backups/
# 确认无用后再删，例如：
# sudo rm -f /etc/nginx/backups/gz-intranet.sites-enabled.bak.2026-12-16
ls -l /etc/nginx/sites-enabled/   # 不应有 .bak
```

---

## 6. 待验证项（S7 登记，S8 回填）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| `sudo nginx -t` | **已验证（S7）** | `nginx` 1.30.4 于 `<host>`：安装后 syntax ok / test successful，无冲突警告（`S7-deploy.md` V18） |
| reload 后响应头 | **已验证（S7）** | CSP、X-Content-Type-Options、X-Frame-Options、Referrer-Policy、HSTS 均在；`/_astro/` 为 immutable（V9–V12） |
| report-only 预演结果 | **已验证（S7）** | `/ai-radar/`（7 视图 + 刷新）、`/software-tracker/` 零违规；`/birthday/` 未提交表单且有 snippet CSP 盲区，不作为证据（§2） |
| HTTP:80 实际行为 | **已验证（S7）** | 直接 200 提供站点，**不跳转 HTTPS**；现状保留（V14） |
| HSTS 在 8443 的作用 | **已验证头存在；作用有限** | 80 与 8443 响应均带 HSTS；8443 非 443，不会把 `http://host:80` 升级到 8443。按现状保留、不扩大承诺（V11） |
| `/birthday/` 的 `onsubmit` | **已知缺陷（未修）** | 只在提交表单时触发；未放宽 `script-src`；留 S10 |

> 结论：S7 登记项均已实测或有明确处置；唯一未关闭的是 `/birthday/` 的 `onsubmit` 既有缺陷。

---

## 7. 本机静态校验记录（T3，2026-12-16，历史）

> S7 已在 gz 上用真实 nginx 完成验证（§6）；以下是当时本机无 nginx 时的静态校验，保留作记录。

本机没有 nginx 二进制，无法执行真正的语法检查；已做的静态校验：

- 花括号配平、逐行双引号成对（去注释后）；
- 恰好一个 `server` 块、一个 `map $uri $csp`；块栈无未闭合 / 多余 `}`；
- 指令均在已知 nginx 指令白名单内（`map`/`server`/`listen`/`root`/`location`/`add_header`/`alias`/`try_files`/`deny`/`allow`/`include`/`return`/`ssl_*`/`charset`/`index`/`server_tokens`）；
- 现网基线逐字保留：三条 `listen`、`root /var/www/html`、birthday 的 301 与 `include`、`location /`、隐藏文件 deny、四个 data alias（含各自 deny 规则）；
- CSP 审计：无 `unsafe-eval`、无外部主机；`unsafe-inline` 只出现在一条豁免路径（`/go-quota/`）；`/ai-radar/`、`/software-tracker/`、`/birthday/`、`/`、`/_astro/` 均映射到严格策略；
- `server` 级与 `/_astro/` 内各自具备全套安全头，同一块内无重复 `add_header`；
- 只有一条 `listen ...:80`，无 `return 30x https://` / HTTPS `rewrite`（不新增盲跳）；
- `root /var/www/base;` 恰好出现三次（`location = /`、`location ^~ /_astro/`、新增 `location ^~ /password-generator/`）。

证据缺口：以上不是 nginx 解析器；真正的语法与运行行为以 S7 的 `sudo nginx -t`、reload 和 curl 复核为准。
