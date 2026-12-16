# CSP report-only 预演与上线 / 回滚流程（T3）

配套配置源：`deploy/nginx/gz-intranet.conf`。本文只给可照做的步骤，**不在本地执行**：本机没有 nginx、没有 sudo、也没有服务器访问权，全部服务器操作留到 S7 由发起人在场执行。

范围：同一 nginx server 内新旧两侧拓扑 + `map $uri $csp` 分级 CSP + 安全头 + `/_astro/` 长缓存。配置只引用证书路径，不含证书内容或私钥。

---

## 1. 配置要点（复核用）

| 项目 | 值 |
| --- | --- |
| 默认 root | `/var/www/html`（旧侧，六个工具、`assets/css/base.css`、birthday include、四个 data alias 不动） |
| 新侧 root | `/var/www/base`，仅 `location = /` 与 `location ^~ /_astro/` |
| 基座 CSP | `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'` |
| 旧路径豁免 | 仅 `/password-generator/`、`/concert-tracker/`、`/go-quota/` 的 `style-src 'unsafe-inline'`；`script-src` 一律不放宽 |
| `/ai-radar/`、`/software-tracker/` | 不设例外，强制严格策略；上线前按第 2 节预演 |
| `/birthday/` | 不新增豁免；`onsubmit` 是既有缺陷，只在 report-only 中记录 |
| `/_astro/` | `Cache-Control: public, max-age=31536000, immutable`（该 location 内重复了全套安全头，避免 `add_header` 继承丢失） |
| HTTP:80 | 保持现状，**不新增盲跳 HTTPS**（HTTPS 在 8443 非 443，S7 实测后定） |

> 访问地址以实际 `listen` 为准（`deploy/nginx/gz-intranet.conf`）：明文 HTTP 用 `http://10.144.144.254`（80），HTTPS 用 `https://10.144.144.254:8443` 或 `https://gz-server.tail91d850.ts.net:8443`（8443，**不是** 443）。下文所有 curl / 浏览器地址都按此端口书写。

> `location = /` 用 `try_files /index.html =404` 而不是 `index`：`index` 会内部跳转到 `/index.html`，重新匹配 `location /` 而落回旧侧 root。

---

## 2. report-only 预演（上线前）

目的：在**不影响现网**的前提下，先观察 `/ai-radar/`、`/software-tracker/`（以及 `/birthday/`）在严格策略下会不会被拦截。report-only 策略不执行拦截，只把违规写进浏览器控制台。

### 2.1 临时补丁

在 gz 上编辑 `/etc/nginx/sites-available/gz-intranet`（现网文件），在 http 上下文（文件顶部、任何 `server` 块之外）加入：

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

### 2.2 校验并生效

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 2.3 采集

在 tailnet 内的浏览器打开并操作：

- `https://gz-server.tail91d850.ts.net:8443/ai-radar/`：列表、筛选、图表等主要交互；
- `https://gz-server.tail91d850.ts.net:8443/software-tracker/`：列表、详情；
- `https://gz-server.tail91d850.ts.net:8443/birthday/`：只观察、记录。

打开 DevTools Console，筛选 `Content Security Policy` / `Refused to`，记录 `blockedURI`、`violatedDirective`、来源页面。没有 report endpoint，报告只存在于浏览器控制台；如需留档，把控制台文本贴进 S7 验收记录（不要建日志文件进仓库）。

### 2.4 判定

- `/ai-radar/`、`/software-tracker/`：**无违规**才切强制；有违规先定位页面源码，修页面或补逐条豁免并在 ADR/验收记录里写明原因与迁移计划。
- `/birthday/`：`onsubmit` 的内联事件处理器预计会被 `script-src` 拦截，这是**既有缺陷**，只记录，**不为它放宽 `script-src`**。
- 预演结束后**删除** 2.1 的两段临时内容，确认文件与仓库配置源一致（或直接进入第 3 节覆盖安装）。

---

## 3. 上线（切换为强制策略）

> **部署顺序：先部署 /var/www/base，再切换 nginx 配置。**
> 新配置的 `location = /` 用 `try_files /index.html =404` 直接读 `/var/www/base/index.html`；首次上线时该目录还不存在（当前 gz 上就没有）。若先切配置，`/` 会从现在的 200 立刻变成 404，直到新侧部署完成。
> 正确顺序：
>
> 1. 先按 `deploy/DEPLOY.md` 第 7 节部署新侧产物：`sudo env DIST_DIR=... deploy/scripts/deploy.sh`；
> 2. 确认 `ls /var/www/base/index.html` 存在；
> 3. 再执行下面的 3.1 / 3.2 / 3.3 切换 nginx 配置。
>
> 反向顺序（先切配置、后部署）会让入口页 `/` 404；若已切错，按第 4 节回滚配置，或立即补部署新侧。

### 3.1 备份与清场

`sites-enabled/*` 会被 nginx 通配 include，**`.bak` 文件留在该目录会被当成第二个 server 块**，因此备份不能留在 `sites-enabled`。

```bash
# sites-enabled 下的 .bak 会被 include 通配进来，先清理
sudo rm -f /etc/nginx/sites-enabled/gz-intranet.bak.2026-12-16

# 现网配置备份（放 sites-available，不会被 include）
sudo cp -a /etc/nginx/sites-available/gz-intranet /etc/nginx/sites-available/gz-intranet.bak.2026-12-16
```

### 3.2 安装与校验

配置源是仓库里的 `deploy/nginx/gz-intranet.conf`。gz 上的 checkout 在 `/var/www/html`，**可能落后于复核版本**（2026-12-16 复核时 gz 是 `5ca76d4`，连 `deploy/nginx/` 目录都没有）。先更新 checkout 并确认文件存在：

```bash
ssh gz 'sudo git -C /var/www/html pull'
ssh gz 'ls -l /var/www/html/deploy/nginx/gz-intranet.conf'
```

若 gz 的 checkout 不能更新（或你不信任它的版本），改从开发机把复核过的配置传上去：

```bash
scp deploy/nginx/gz-intranet.conf gz:/tmp/gz-intranet.conf
```

然后安装（源路径二选一：gz checkout 或上一步传到 `/tmp` 的副本）：

```bash
# 方式一：gz checkout 里的配置（已更新到复核版本）
sudo install -m 0644 /var/www/html/deploy/nginx/gz-intranet.conf /etc/nginx/sites-available/gz-intranet
# 方式二：开发机传到 /tmp 的配置
# sudo install -m 0644 /tmp/gz-intranet.conf /etc/nginx/sites-available/gz-intranet

sudo ln -sf /etc/nginx/sites-available/gz-intranet /etc/nginx/sites-enabled/gz-intranet

# 确认没有多余站点文件（尤其 .bak）
ls -l /etc/nginx/sites-enabled/

# 必须通过后才能继续
sudo nginx -t
```

### 3.3 生效与复核

```bash
sudo systemctl reload nginx
# reload 未生效或异常时改用：sudo systemctl restart nginx
sudo systemctl is-active nginx
```

tailnet 内复核（在任一 tailnet 设备执行）：

```bash
# 入口页与哈希资源走新侧
curl -skI https://gz-server.tail91d850.ts.net:8443/ | grep -iE 'content-security-policy|cache-control|x-frame|x-content|referrer|strict-transport'
curl -skI https://gz-server.tail91d850.ts.net:8443/_astro/<实际文件名>.css | grep -i cache-control   # 期望 immutable

# 旧侧行为不变
curl -skI https://gz-server.tail91d850.ts.net:8443/assets/css/base.css | head -1    # 200
curl -skI https://gz-server.tail91d850.ts.net:8443/password-generator/ | grep -i content-security-policy   # 含 style-src 'self' 'unsafe-inline'
curl -skI https://gz-server.tail91d850.ts.net:8443/ai-radar/ | grep -i content-security-policy             # 严格，无 unsafe-inline
curl -skI https://gz-server.tail91d850.ts.net:8443/software-tracker/ | grep -i content-security-policy    # 严格，无 unsafe-inline
curl -skI https://gz-server.tail91d850.ts.net:8443/go-quota/ | grep -i content-security-policy             # 含 style-src 'unsafe-inline'

# data alias 白名单/黑名单仍生效
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/status.json -o /dev/null -w '%{http_code}\n'  # 200
curl -sk https://gz-server.tail91d850.ts.net:8443/software-tracker/data/config.json -o /dev/null -w '%{http_code}\n'  # 403

# HTTP:80 只记录现状，不作为本次变更项
curl -sI http://10.144.144.254/ | head -5
```

---

## 4. 回滚

在清理备份之前，任何一步失败都可回滚：

```bash
sudo install -m 0644 /etc/nginx/sites-available/gz-intranet.bak.2026-12-16 /etc/nginx/sites-available/gz-intranet
sudo nginx -t && sudo systemctl reload nginx
```

回滚只涉及配置文件；新侧 `/var/www/base` 与旧侧 `/var/www/html` 都未被本次配置改动，无需动文件。

---

## 5. 清理

验收通过（第 3.3 节全部符合预期）后再删除回滚副本：

```bash
sudo rm -f /etc/nginx/sites-enabled/gz-intranet.bak.2026-12-16
sudo rm -f /etc/nginx/sites-available/gz-intranet.bak.2026-12-16
ls -l /etc/nginx/sites-enabled/   # 不应再有 .bak
```

---

## 6. 待验证项（S7 登记）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| `sudo nginx -t` | **待验证** | 本机无 nginx，未执行；只在 S7 的 gz 上验证 |
| reload 后响应头 | **待验证** | 第 3.3 节 curl 清单 |
| report-only 预演结果 | **待验证** | 第 2 节，需浏览器操作 |
| HTTP:80 实际行为 | **待验证** | 保持现状不跳转，S7 实测后再定是否需要调整 |
| HSTS 在 8443 的作用 | **待验证** | HSTS 只对默认 443 的升级有意义；8443 为非标准端口，按现状保留头、不扩大承诺 |
| `/birthday/` 的 `onsubmit` | **已知缺陷** | report-only 记录，不新增 `script-src` 豁免 |

---

## 7. 本机静态校验记录（T3，2026-12-16）

本机没有 nginx 二进制，无法执行真正的语法检查；已做的静态校验：

- 花括号配平、逐行双引号成对（去注释后）；
- 恰好一个 `server` 块、一个 `map $uri $csp`；块栈无未闭合 / 多余 `}`；
- 指令均在已知 nginx 指令白名单内（`map`/`server`/`listen`/`root`/`location`/`add_header`/`alias`/`try_files`/`deny`/`allow`/`include`/`return`/`ssl_*`/`charset`/`index`/`server_tokens`）；
- 现网基线逐字保留：三条 `listen`、`root /var/www/html`、birthday 的 301 与 `include`、`location /`、隐藏文件 deny、四个 data alias（含各自 deny 规则）；
- CSP 审计：无 `unsafe-eval`、无外部主机；`unsafe-inline` 只出现在三条豁免路径；`/ai-radar/`、`/software-tracker/`、`/birthday/`、`/`、`/_astro/` 均映射到严格策略；
- `server` 级与 `/_astro/` 内各自具备全套安全头，同一块内无重复 `add_header`；
- 只有一条 `listen ...:80`，无 `return 30x https://` / HTTPS `rewrite`（不新增盲跳）；
- `root /var/www/base;` 恰好出现两次（`location = /`、`location ^~ /_astro/`）。

证据缺口：以上不是 nginx 解析器；真正的语法与运行行为以 S7 的 `sudo nginx -t`、reload 和 curl 复核为准。
