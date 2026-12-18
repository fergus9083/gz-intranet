# Operations runbook: entry page, password generator and concert tracker / 运维手册：入口页、密码生成器与演唱会行程页

> Type / 类型: how-to. Readers / 读者: operators deploying, observing or rolling back the entry page, the password generator and the concert tracker.
> Script-level runbook / 脚本级手册: `deploy/DEPLOY.md`. Topology / 拓扑: `docs/adr/0003-two-root-deployment-topology.md`; concert-tracker path and CSP / 演唱会行程页路径与 CSP: `docs/adr/0007-concert-tracker-page-serving-and-csp-convergence.md`.

## 0. When to use this / 何时用

**English.** Use this when you ship a new build of the entry page, the password generator or the concert tracker, watch it after a switch, or need to put the previous version back. It covers the new side only; the legacy side that serves the other tools is never written by deploy or rollback.

**中文。** 部署入口页、密码生成器或演唱会行程页产物、切换后观察、或需要恢复上一版时用本文。本文只涉及新侧；提供其余工具的旧侧永远不被部署或回滚写入。

## 1. Prerequisites / 前置条件

- SSH access to `<host>` with a sudo-capable account. / 能 SSH 到 `<host>`，账号有 sudo。
- nginx installed and the site server block already serving `/`. / 已装 nginx，站点 server 块已能提供 `/`。
- For HTTPS: a certificate and key installed on the server; this repository only references their paths. / 用 HTTPS 时：服务器上已装证书与私钥；本仓库只引用路径。
- A built `dist/` from the exact commit you intend to ship. / 用要上线的那个 commit 构建好的 `dist/`。
- `deploy/scripts/` copied to `<deploy-dir>` on the server. / 服务器上的 `<deploy-dir>` 有 `deploy/scripts/` 的副本。

Replace the placeholders with your own values. Real deployment values are deliberately not stored in this repository. When copying a command, replace the whole token including the angle brackets (for example `<host>` → `example-host`); a literal `<...>` in a shell would be read as redirection.
把占位符换成你自己的值；真实部署值不写进本仓库。复制命令时连同尖括号一起替换（例如 `<host>` → `example-host`），否则 shell 会把 `<...>` 当成重定向。

| Placeholder | Meaning | Example shape |
| --- | --- | --- |
| `<host>` | SSH target | `example-host` |
| `<site-root>` | entry-page root (new side) | `/var/www/<site>` |
| `<legacy-root>` | tools root (old side) | `/var/www/<legacy>` |
| `<backup-root>` | entry-page backups | `/var/backups/<site>` |
| `<deploy-dir>` | deploy scripts on the server | `/opt/<site>-deploy-scripts` |
| `<dist-dir>` | staged build outside the site root | `/opt/<site>-dist-<commit>` |
| `<https-port>` | HTTPS port, if used | `8443` |
| `<nginx-backup>` | nginx config backup made before a switch | `/etc/nginx/backups/<site>.pre-switch` |

## 2. Deploy / 部署

1. **Build and gate / 构建与门禁** on the dev machine. Stop if any command fails.

   ```bash
   npm ci
   npm run build
   npm run check:dist
   npm test
   ```

2. **Stage the build outside the site root / 传到站点外暂存目录.** Keep the directory versioned by commit; do not overwrite the previous staging directory.

   ```bash
   rsync -a --checksum --delete dist/ <host>:<dist-dir>/
   ```

3. **Align the server script copy / 对齐脚本副本.** The rollback script is part of incident response, so it must match the pinned tree.

   ```bash
   rsync -a deploy/scripts/ <host>:<deploy-dir>/
   ssh <host> 'cd <deploy-dir> && sha256sum *.sh' | sort > /tmp/remote.sha
   (cd deploy/scripts && sha256sum *.sh) | sort > /tmp/local.sha
   diff -u /tmp/local.sha /tmp/remote.sha   # must be empty
   ```

4. **Deploy / 执行部署.**

   ```bash
   ssh <host> 'sudo env DIST_DIR=<dist-dir> <deploy-dir>/deploy.sh'
   ```

   `deploy.sh` backs up the current new side, rsyncs with `--delete` limited to `<site-root>`, normalizes permissions, runs `nginx -t`, reloads nginx, and rolls back automatically if validation or reload fails.

5. **Verify / 切后验证.**

   ```bash
   curl -sI http://<host>/ | head
   curl -skI https://<host>:<https-port>/ | head
   curl -skI https://<host>:<https-port>/concert-tracker/ | head
   curl -skI https://<host>:<https-port>/password-generator/ | head
   ```

   Expect status 200, the pinned CSP header, and `/_astro/` assets returning 200 with a long cache header. The concert tracker must show strict CSP with no `unsafe-inline`; `/go-quota/` keeps its documented legacy style exception only. Check the tool entries and data whitelist you rely on.

### Concert tracker path / 演唱会行程页路径

The tracker is served by `location ^~ /concert-tracker/` on the new side. Its legacy `style-src 'unsafe-inline'` `map` exception was removed, so the page inherits the server-level strict CSP with no exception; `/go-quota/` is the only remaining legacy style exception. Deploy the new-side build **before** installing this location. The three `concert-tracker/data/*.json` files are read-only allowlisted aliases; `backup.sh`, `config.json` and every other non-allowlisted path must stay 403.
演唱会行程页由新侧 `location ^~ /concert-tracker/` 提供；旧的 `style-src 'unsafe-inline'` map 例外已移除，该路径继承 server 级严格 CSP、无豁免；`/go-quota/` 是唯一保留的历史 style 例外。先部署新侧产物再装该 location。三个 `concert-tracker/data/*.json` 是只读白名单 alias；`backup.sh`、`config.json` 及其他非白名单路径必须保持 403。

### Password generator path / 密码生成器路径

The generator is served by `location ^~ /password-generator/` on the new side. That location writes no `add_header`, so it inherits every server-level security header and has **no** `unsafe-inline` exception. Deploy the new-side build **before** installing this location, and remove any legacy `map` exception for the path only after curl confirms strict CSP. `crypto.js` and `app.js` must both return 200 with a JS content type; a 403 means the `^~` prefix is losing to the dot-file deny rule.
密码生成器由新侧 `location ^~ /password-generator/` 提供；该 location 不写 `add_header`，因此继承 server 级全部安全头，**没有** `unsafe-inline` 豁免。先部署新侧产物，再装该 location；curl 确认严格 CSP 后才删该路径的历史 `map` 例外。`crypto.js` 与 `app.js` 必须都返回 200 且 Content-Type 为 JS；403 说明 `^~` 没压过点文件 deny 规则。

## 3. Observation window / 观察窗

Watch for 30 minutes and sample every 5 minutes: **7 samples** (first sample + 6 intervals). Record every sample; the final verdict is confirmed only after sample 7. An in-progress window is not an observed pass.
持续观察 30 分钟，每 5 分钟抽样一次，共 **7 次**（首样 + 6 个间隔），逐次记录；只有第 7 次采样完成后才能确认结论，进行中的观察不算通过。

| Check / 检查项 | Roll back if / 命中即回滚 |
| --- | --- |
| `/` over HTTP and HTTPS | status ≠ 200 |
| CSP header | missing or different from the pinned value |
| `time_total` | > 1.0 s (an intranet baseline is milliseconds) |
| `/password-generator/` and its two scripts | any status ≠ 200, or CSP contains `unsafe-inline` / `unsafe-eval` / an external host |
| `/concert-tracker/` and its three data JSON | any status ≠ 200, CSP contains `unsafe-inline` / `unsafe-eval` / an external host, or a whitelisted JSON changes from 200 |
| Tool entries / data whitelist | a status changes from its baseline (for example 200 → 404, or an allowed JSON becomes 403) |
| nginx | `nginx -t` fails, nginx is not active, or the error log gains a real `[error]` |

Expected log noise: requests for denied data files such as `config.json` produce `[error] access forbidden by rule` while returning 403. That is the whitelist working, not a regression; do not roll back for those lines alone.

```bash
for i in $(seq 0 6); do
  printf '%s ' "$(date -Is)"
  curl -sk -o /dev/null -w 'entry %{http_code} %{time_total}s\n' https://<host>:<https-port>/
  curl -sk -o /dev/null -w 'pg %{http_code} %{time_total}s\n' https://<host>:<https-port>/password-generator/
  curl -sk -o /dev/null -w 'ct %{http_code} %{time_total}s\n' https://<host>:<https-port>/concert-tracker/
  [ "$i" -lt 6 ] && sleep 300
done | tee -a <observe-log>
```

## 4. Rollback / 回滚

If the failure is the password-generator or concert-tracker route or its CSP, first revert the nginx change (restore the relevant legacy `map` exception and remove that `^~` location), run `nginx -t`, reload, then roll back the new-side files. Keep the same order in reverse as deploy: config back first, files second.
若问题出在密码生成器或演唱会行程页路由或其 CSP，先回滚 nginx 改动（恢复对应历史 `map` 例外、删除对应 `^~` location），`nginx -t` 后 reload，再回滚新侧文件；顺序与部署相反：先退配置，再退文件。

```bash
# latest backup / 最近一次备份
ssh <host> 'sudo <deploy-dir>/rollback.sh'

# a named backup / 指定备份
ssh <host> 'sudo <deploy-dir>/rollback.sh <backup-name>'

# nginx config: restore the copy made before the config switch / nginx 配置：恢复切配置前备份
ssh <host> 'sudo cp -p <nginx-backup> /etc/nginx/sites-available/<site> && sudo nginx -t && sudo systemctl reload nginx'
```

- **Mechanism / 机制**：rsync from `<backup-root>/latest` (or the named backup) back to `<site-root>`, then `nginx -t` + reload; if that fails, it restores the pre-rollback state. 从备份切回新侧，再做 nginx 校验与 reload；失败时恢复回滚前状态。
- **Time / 耗时**：static files only; the drill and the rollback both took seconds, well under the 5-minute limit. The 2026-12-18 drill measured **1 s** (limit 300 s); the script warns above 300 s. 只有静态文件，演练与回滚都是秒级；2026-12-18 的回滚演练实测 **1 秒**（上限 300 秒），超过 300 秒会告警。
- **Point of no return / 不可逆点**：none while the backup exists. Backups are not pruned automatically. 只要备份还在就没有不可逆点；备份不会自动清理。
- **Legacy side / 旧侧**：never touched. 全程不参与。

## 5. Backups / 备份

- Entry page / 入口页：`<backup-root>/<YYYYmmdd-HHMMSS>/` plus `<backup>.info`; `latest` points to the most recent. 加同级元数据，`latest` 指向最近一次。
- nginx config / 配置：back it up before any config change (for example under `/etc/nginx/backups/`). 改配置前手工备份。
- Tools and data / 工具与数据：outside this flow; back them up separately. 不在本流程内，另行备份。
- Restore order / 恢复顺序：confirm the nginx config is valid, restore the entry page, then verify `/` and the tool entries. 先确认配置可用，再恢复入口页，最后复核入口与工具。

## 6. Troubleshooting / 排障

| Symptom / 现象 | Likely cause / 可能原因 | Action / 处理 |
| --- | --- | --- |
| `/` returns 404 after a config switch | new side was not deployed first | deploy the new side, or roll the nginx config back |
| `/_astro/*` returns 404 after a deploy | HTML from a different build than the assets | redeploy the matching `dist/`; do not mix builds |
| deploy exits non-zero after `nginx -t` | bad nginx config | read the output; the script should have rolled back; fix the config, then redeploy |
| rollback exits non-zero | no complete backup, or nginx still invalid | check `<backup-root>` and `nginx -t`; restore the config from its backup |
| 403 on a data JSON | file name matches the deny list, or permissions changed | compare with `docs/data-model.md`; check file ownership and mode |
| browser warns about the certificate | self-signed or expired certificate | check `openssl x509 -enddate`; renewal is an open item (`docs/known-issues.md`) |
| HTTPS works on one port only | no listener on 443 by design | use the configured HTTPS port (`<https-port>`), not 443 |
| `/tool-skeleton/` is 404 | the skeleton is a template, not a page; it lives in `src/templates/tool-skeleton.astro` and is not built | expected; copy it to `src/pages/<slug>.astro` when adding a tool |
| `/concert-tracker/` is 404 after a config switch | its `location ^~ /concert-tracker/` was not installed after the new-side deploy | install that location and reload; keep the new side deployed first |
| concert tracker shows no timeline | data alias missing, or data files not allowlisted | confirm the three `concert-tracker/data/*.json` return 200 and other paths stay 403 (see `docs/data-model.md`) |

## 7. Escalation / 升级与求助

1. Re-read this page and `deploy/DEPLOY.md`; run `sudo nginx -t` and `systemctl is-active nginx`. 先重读文档，查 nginx 状态。
2. Reproduce in the sandbox: `bash deploy/scripts/sandbox-test.sh` (no production writes). 在沙箱复现，不碰生产。
3. Open a GitHub issue with the command, output and redacted paths. Never paste certificates, private keys, tokens or full server configs. 提交 issue 时脱敏，不贴证书、私钥、token 或完整服务器配置。
4. For a security problem, use the private channel in `SECURITY.md`. 安全问题走私密渠道。
