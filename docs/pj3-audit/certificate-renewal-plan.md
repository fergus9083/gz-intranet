# 证书 2027-03-13 到期 — 续期/退场计划（未执行）

> **状态：未续期、未触碰凭据。** 本文件只给时间点、责任人/命令、检查方式。按既有决定执行，不实际改服务器、不读取或输出 `.key` 明文、不调用 `tailscale cert`。

## 1. 现状与前提

- 证书：`/etc/ssl/<server-hostname>.{crt,key}`，CN=`<server-hostname>`（Let's Encrypt），到期 **2027-03-13**；nginx 在 `8443` 引用（`deploy/nginx/intranet-nav.conf:39-41,50-51`）。
- `tailscaled` 在目标服务器未运行（内网通道已改 EasyTier，`<server-ip>`），`<server-hostname>` 当前不可解析；文件式证书原本靠 `tailscale cert` 续期，现已不可依赖（`deploy/证书续期.md` S8 注记、`docs/known-issues.md` C 节）。
- **既有决定（2026-12-17，用户选定 A）**：到期后**只用 80 HTTP**；证书到期前 8443 照常，到期后移除 8443 监听与证书引用，入口与工具改用 80。HTTP:80 不依赖证书。
- 仓库里已有自动续期脚本 `/home/<user>/tailscale-cert-renew/renew.sh` 与 cron `0 3 1 * *`（每月 1 号 03:00，Asia/Shanghai），剩余 >30 天会 SKIP；剩余 ≤30 天时会尝试续期，但由于 `tailscaled` 未运行，该路径不可靠。
- 本计划以决定 A 为准。若决定改为 B（临时重启 Tailscale 续一次）/ C（自签含 IP SAN）/ D（真实域名 + 自动证书），需重新出计划，不可照本文件执行续期。

## 2. 时间点、动作、责任人、命令

> 责任人统一为**用户/运维执行者**（有 `ssh <host>` 权限的人）。本 agent 不执行下列 ssh 与配置变更。`<host>`/`<user>`/`<server-hostname>`/`<server-ip>` 沿用仓库文档占位符，真实值只在用户侧环境与凭据里。

| 时间点 | 日期 | 动作 | 命令 / 操作 | 检查方式（期望结果） |
| --- | --- | --- | --- | --- |
| T-60 | 2027-01-12 | 复核决定 A 是否仍成立；核对到期日与 80 可用性 | `ssh <host> 'sudo openssl x509 -in /etc/ssl/<server-hostname>.crt -noout -enddate'`<br>`curl -sS -o /dev/null -w '%{http_code}\n' http://<server-ip>/` | `notAfter=Mar 13 00:00:00 2027 GMT` 左右；HTTP 返回 `200`；确认「只用 80」仍是用户决定 |
| T-30 | 2027-02-11 | **停用自动续期 cron**（避免≤30 天时脚本尝试 `tailscale cert` 失败并反复 Bark 告警）；保留脚本与日志，不删文件 | `ssh <host> 'crontab -l'`<br>`ssh <host> 'crontab -l \| sed "s|^0 3 1 \* \* /home/<user>/tailscale-cert-renew/renew.sh|# &|" \| crontab -'`<br>`ssh <host> 'crontab -l \| grep tailscale-cert-renew'` | 最后一条应只显示被注释行；`renew.log` 不再新增失败续期记录。注意：这只是注释 cron，**不碰证书与密钥文件** |
| T-30 | 2027-02-11 | 确认 8443 仍可用（到期前照常） | `curl -sS --max-time 5 -o /dev/null -w '%{http_code}\n' https://<server-hostname>:8443/concert-tracker/` | 返回 `200`；若已不可达，记录原因并提前进入 T-14 的稳定态 |
| T-14 | 2027-02-27 | 在仓库准备「移除 8443」配置改动（本地改、走评审/沙箱自检，**不在此时上线**） | 修改 `deploy/nginx/intranet-nav.conf`：删除 `listen <lan-ip>:8443 ssl;`、`listen <server-ip>:8443 ssl;`、`server_name <server-hostname>;`、`ssl_certificate`/`ssl_certificate_key` 两行，保留 80 server 块；同步 `deploy/scripts/sandbox-test.sh:193-195,219` 中要求 URL 带 `:8443` 的断言；同步文档 `deploy/DEPLOY.md`、`deploy/证书续期.md`、`deploy/nginx/csp-report-only.md`、`README.md`、`docs/known-issues.md` C 节 | `git diff` 仅含上述文件；`bash deploy/scripts/sandbox-test.sh` 绿；`npm run check:dist`（如涉及前端文案 URL）绿 |
| T-7 | 2027-03-06 | 上线 nginx 改动：先备份现网配置，再替换、`nginx -t`、**reload**（不用 restart） | `ssh <host> 'sudo cp -a /etc/nginx/sites-available/intranet-nav /root/intranet-nav-pre8443retire.bak'`<br>按仓库部署流程更新配置<br>`ssh <host> 'sudo nginx -t && sudo systemctl reload nginx'` | `nginx -t` 成功；reload 后 80 正常；若 `nginx -t` 失败则用 `.bak` 回滚并停止 |
| T-7 | 2027-03-06 | 验证稳定态：80 全站可用、8443 已关闭 | `for p in "" concert-tracker/ concert-tracker/following.html password-generator/; do curl -sS -o /dev/null -w "%{http_code} $p\n" "http://<server-ip>/$p"; done`<br>`ssh <host> 'sudo ss -lntp \| grep -E ":80\|:8443"'`<br>`curl -sS --max-time 3 -o /dev/null -w '%{http_code}\n' https://<server-hostname>:8443/` | 80 各路径均 `200`；`ss` 只有 `:80` 无 `:8443`；8443 curl 连接失败/超时（预期） |
| T-1 | 2027-03-12 | 最后值守：再查证书到期与 8443 状态；确认文档已标记 C 节闭环 | 同 T-60 的 `openssl` 与 T-7 的 80/8443 检查 | 8443 已退场则证书到期对服务无影响；若仍未退场，立即执行 T-7 的 nginx 退场步骤（应急） |
| T0 | 2027-03-13 | 证书到期日：不再做任何续期动作 | 无（仅观察） | 全站 80 正常；无用户可感知中断 |
| T+1 | 2027-03-14 | 关闭事项：把 `docs/known-issues.md` C 节标为已闭环，归档本次检查记录 | 文档更新 | `git status` 干净；C 节标注「已按决定 A 退场 8443，2027-03-14」 |

## 3. 检查方式汇总（只读、安全）

```sh
# 证书到期日（不读私钥）
ssh <host> 'sudo openssl x509 -in /etc/ssl/<server-hostname>.crt -noout -enddate'

# 自动续期 cron 与日志
ssh <host> 'crontab -l | grep tailscale-cert-renew'
ssh <host> 'tail -20 /home/<user>/tailscale-cert-renew/renew.log'

# 监听端口与 HTTP 可达性
ssh <host> 'sudo ss -lntp | grep -E ":80|:8443"'
curl -sS -o /dev/null -w '%{http_code}\n' http://<server-ip>/
curl -sS --max-time 3 -o /dev/null -w '%{http_code}\n' https://<server-hostname>:8443/

# nginx 语法
ssh <host> 'sudo nginx -t'
```

## 4. 风险与注意

- **绝不**在本次任务或本计划中执行 `tailscale cert`、续期脚本实跑（除既有 SKIP 语义）、`systemctl restart nginx` 或任何输出 `.key` 明文的操作；nginx 一律 `reload`。
- 注释 cron 只影响自动续期任务，**不动** `/etc/ssl/` 下证书与私钥，也不改文件权限。
- 若 T-14 到 T-1 期间决定临时改为 B/C/D，需撤销「移除 8443」准备并重新评审；本计划默认 A。
- 80 是明文 HTTP：这是用户在决定 A 中接受的内网方案（Tailnet/EasyTier 即鉴权层），本文件不对此做安全背书，只记录执行路径。
