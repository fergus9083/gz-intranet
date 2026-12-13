# 部署与恢复说明（gz-intranet）

本文件说明如何把广州服务器（SSH alias `gz`，Tailscale IP `100.121.159.73`）从对外 HTTPS 站点改造成仅 Tailscale 内网可访问的个人导航站，以及误删或换机后如何从公开仓库恢复。

配套模板：`deploy/nginx.conf.template`。本文件与模板均**不含证书私钥与 token**；证书由 `tailscale cert` 在服务器上签发，token 只在本地钥匙串中，绝不写入任何文件、仓库或对话。

---

## 0. 前置与硬约束（务必先读）

- **删除是破坏性、不可逆操作，须发起人现场确认目录路径后再执行。** 待删路径为 `/var/www/guiyang` 与 `/var/www/guiyang-v3`，确认无误方可删除；不得凭猜测执行 `rm -rf`。
- 删除后**不留备份**；一旦删除无法找回。
- **个人内容不在公开仓库中**（由 `.gitignore` 排除）。仓库只放代码与框架骨架；个人内容需发起人另行从私有备份恢复，不在本流程范围内。
- 全程在服务器 `gz` 上操作；先改 nginx/UFW，再动 DNS（DNS 由发起人在域名商处理）。

---

## 1. 现场确认删除路径

在 `gz` 上列出待删目录，交发起人当面核对：

```bash
ssh gz
ls -ld /var/www/guiyang /var/www/guiyang-v3 /var/www/html
```

发起人确认这两个目录就是要删除的旧站点目录后，继续下一步。

## 2. 删除旧目录、清空网站根

```bash
# 须发起人现场确认后再执行
sudo rm -rf /var/www/guiyang /var/www/guiyang-v3

# 清空网站根（nginx 默认页）
sudo rm -rf /var/www/html
```

此刻 `/var/www/html` 为空，站点根暂为空，等待第 3 步从仓库拉取填充。

## 3. 从 GitHub clone 仓库到网站根

```bash
sudo git clone https://github.com/fergust9083/gz-intranet.git /var/www/html
```

仓库地址：`https://github.com/fergust9083/gz-intranet`；本地 `/var/www/html` 即该仓库的 clone。

## 4. 签发 Tailscale HTTPS 证书

```bash
cd /etc/ssl && sudo tailscale cert gz-server.tail91d850.ts.net
```

确认生成：

```bash
ls -1 /etc/ssl/gz-server.tail91d850.ts.net.*
# 应显示 .crt 与 .key
sudo tailscale cert list
```

## 5. 安装 nginx 配置

把 `deploy/nginx.conf.template` 安装为站点配置（只监听 Tailscale IP 的 443）：

```bash
sudo cp /path/to/gz-intranet/deploy/nginx.conf.template \
        /etc/nginx/sites-available/gz-intranet
sudo ln -sf /etc/nginx/sites-available/gz-intranet /etc/nginx/sites-enabled/gz-intranet

# 移除旧的公网站点配置
sudo rm -f /etc/nginx/sites-enabled/guiyang

# 校验并重载
sudo nginx -t && sudo systemctl reload nginx
```

模板要点：`listen 100.121.159.73:443 ssl;`、`server_name gz-server.tail91d850.ts.net;`、`root /var/www/html;`，证书路径指向 `/etc/ssl/`；不再使用公网域名证书，不再监听公网端口。

## 6. UFW 收口（删除公网 80/443，保留 SSH 与 DERP）

先按编号查看规则：

```bash
sudo ufw status numbered
```

删除 80/tcp 与 443/tcp 的 Anywhere 规则（IPv4 与 IPv6 各一条）。**按编号从大到小删除最稳妥**，避免删除后编号变化：

```bash
sudo ufw delete <编号>     # 对每一条 80/tcp ALLOW Anywhere 重复
sudo ufw delete <编号>     # 对每一条 443/tcp ALLOW Anywhere 重复
```

也可按规则删除（v4/v6 都要处理）：

```bash
sudo ufw delete allow 80/tcp
sudo ufw delete allow 443/tcp
```

**必须保留**：

- `22/tcp on tailscale0 ALLOW` —— Tailscale 内网 SSH，不可删。
- `8443/tcp ALLOW Anywhere` —— 自定义 DERP，不可删。

复核最终规则，确认无 80/443 的 Anywhere、且 SSH/DERP 仍在：

```bash
sudo ufw status numbered
```

## 7. 验证

- tailnet 内（本机 Mac 已在 tailnet）：`curl -sk https://gz-server.tail91d850.ts.net/` 应返回导航页 HTML；`/password-generator/` 应返回生成器页面。
- 公网 IP 的 80/443 应连接超时或被拒（与 UFW/nginx 收口一致）。
- nginx：`sudo nginx -T 2>&1` 应显示只监听 `100.121.159.73:443`；`systemctl is-active nginx` 为 `active`。
- 域名 `suishouyiji.icu` 的 A/AAAA 记录由发起人在域名商删除（本流程不代做 DNS 操作）。

---

## 8. 从仓库恢复（逆向步骤 / 换机或误删后）

当站点文件损坏或换到新机器时，按如下顺序从公开仓库恢复：

1. 安装 nginx 与 Tailscale，确认 `tailscale up` 已登录、`gz-server.tail91d850.ts.net` 可解析。
2. 从仓库拉取代码：
   ```bash
   sudo rm -rf /var/www/html
   sudo git clone https://github.com/fergust9083/gz-intranet.git /var/www/html
   ```
3. 签发证书（若尚未签发）：
   ```bash
   cd /etc/ssl && sudo tailscale cert gz-server.tail91d850.ts.net
   ```
4. 安装 `deploy/nginx.conf.template`（见第 5 步），`sudo nginx -t && sudo systemctl reload nginx`。
5. 按第 6 步核对 UFW：无 80/443 Anywhere，保留 22/tcp on tailscale0 与 8443/tcp DERP。
6. 按第 7 步验证内网访问与公网不可达。

**恢复后注意**：仓库不含个人内容；原 `/var/www/guiyang`、`/var/www/guiyang-v3` 的个人数据不在仓库中，如需恢复须由发起人从私有备份另行处理。
