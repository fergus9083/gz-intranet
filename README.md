# gz-intranet · 广州服务器内网导航站

> 一个只通过 Tailscale 内网访问的个人导航站，首个板块为「密码生成器」（旧版花密 + 闪星花密 v2）。

## 1. 项目定位与用途

把原本对公网开放的广州服务器，改造成**仅 Tailscale 内网可访问**的个人内容入口。

- 站点导航首页只放一张卡片，点击进入第一个板块「密码生成器」。
- 所有内容都在浏览器本地处理，服务器只提供静态文件，不运行任何后端逻辑。
- 鉴权由 Tailscale 承担：只有加入同一 tailnet 的设备（如你自己的 iPhone、Mac）才能访问，不另建登录系统。
- 代码以公开仓库托管，服务器从仓库拉取部署与恢复；个人内容不进仓库。

访问地址（需在 tailnet 内）：

- 导航首页：<https://gz-server.tail91d850.ts.net/>
- 密码生成器：<https://gz-server.tail91d850.ts.net/password-generator/>

公开仓库：<https://github.com/fergust9083/gz-intranet>

## 2. 功能清单

- 导航首页：单卡片「密码生成器」，点击进入，无虚假占位板块。
- 双算法：旧版（原版花密，HMAC-MD5）与新版（闪星花密 v2，HMAC-SHA256），默认新版。
- 长度：12 / 16 / 20 / 24 / 32 五档预设按钮，外加 4–32 自定义数字框，默认 16 位。
- 实时生成：记忆密码、区分代号、长度、版本任一变化立即重算，并丢弃过期异步结果。
- 遮挡：默认开启，展示「前 3 位 + `•`×中间 + 后 3 位」，可一键取消；复制始终复制完整密码。
- 反馈：复制成功显示「已复制」（约 1.8 秒后消失）；算法或剪贴板失败显示可读错误。
- 不持久化：刷新即清空所有输入；不使用 Cookie / localStorage / sessionStorage。
- 纯前端、零外部依赖：无 CDN、无字体外链、无统计脚本、无任何网络请求。

## 3. 旧版 / 新版算法对比

| 对比项 | 旧版（原版花密） | 新版（闪星花密 v2） |
| --- | --- | --- |
| 核心哈希 | HMAC-MD5 | HMAC-SHA256（两步，第二步以 `ShansingPv2` 为盐） |
| 第一步 | `HMAC_MD5(key=区分代号, message=记忆密码)` 取 hex | `HMAC_SHA256(key=区分代号, message=UTF8(记忆密码))` 先转 hex 字符串 |
| 第二步 | 以 hex 串为 message，分别用 `snow` / `kise` 派生 md5two / md5three | 以第一步 hex 串为 message、`ShansingPv2` 为 key 再 HMAC-SHA256 |
| 字符生成 | md5two 为字符源，md5three 按字符表 `01279abe` 决定字母是否大写 | 取 `ceil(3N/4)` 字节做 Base64 后截前 N 字符 |
| 首位处理 | N ≤ 16 且首位为数字时用 `K` 替换首位；N > 16 直接取前 N 位，不做 K 修正 | 首字符按规则映射为 `!@#$%` 之一（`+`→`$`、`/`→`%`） |
| 其余字符 | 保持十六进制大小写结果 | `+`→`/`、`/`→`\` |
| 长度保证 | 严格 N 位 | 严格 N 位 |
| 哈希实现 | 内联纯 JS MD5（Web Crypto 不支持 MD5） | 浏览器内置 Web Crypto |
| 默认选中 | 否 | 是 |

> 两个算法的测试向量已与原站脚本逐字节比对，全部一致。旧版 12/16 位以 `K` 开头、20/24/32 位以 `1` 开头属预期行为，不是 bug。

## 4. 逐步使用说明

1. 在 tailnet 内（已连接 Tailscale）用浏览器打开 <https://gz-server.tail91d850.ts.net/>。
2. 点击首页唯一的「密码生成器」卡片，进入 <https://gz-server.tail91d850.ts.net/password-generator/>。
3. 选择算法版本：顶部「旧版 / 新版」分段按钮，默认「新版」。
4. 填写「记忆密码」：选择一个与个人信息无关、只由自己知道的密码（输入框为密码类型，不回显）。
5. 填写「区分代号」：例如 `taobao` 或 `tb`，用于为不同站点生成不同密码。
6. 选择长度：点击 12 / 16 / 20 / 24 / 32 档位，或直接在数字框输入 4–32 的整数（超界自动夹到 4–32）。默认 16 位。
7. 查看结果：结果区实时显示生成的密码。默认遮挡中间位数，只显示首尾各 3 位；如需查看完整密码，取消勾选「遮挡中间位数（首尾各保留 3 位）」。
8. 复制：点击「复制」按钮，无论是否遮挡，复制的都是完整未遮挡密码；成功后出现「已复制」提示。
9. 本地预览说明：直接用 `file://` 打开本地 `password-generator/index.html` 仅作预览；新版依赖 Web Crypto 的安全上下文，正式功能请经 Tailscale HTTPS 打开，否则会显示明确错误提示。

## 5. 安全说明

- **纯前端**：所有计算都在你的浏览器本地完成，服务器只提供静态文件，不参与生成。
- **不上传**：记忆密码、区分代号和生成的密码绝不发起任何网络请求，不会发送到服务器或任何第三方。
- **不保存**：不使用 Cookie、localStorage、sessionStorage；刷新页面即清空所有输入。
- **无外部依赖**：不引入任何外部 CDN、字体、统计脚本或外链资源，可离线核对源码。
- **公开仓库不含隐私**：仓库只放代码与框架骨架；个人内容、证书私钥、各类访问凭据均不入库（见 `.gitignore`）。
- **访问受控**：仅 Tailscale tailnet 设备可访问，公网 80/443 已收口，域名 A/AAAA 记录已删除。
- **作者免责声明**：成品效果（含安全性）没有保证，请谨慎使用。

## 6. 目录结构

```
<仓库根>/
├── index.html                  导航页（框架层，仅一张「密码生成器」卡片）
├── assets/css/base.css         共享样式（所有板块共用这一份）
├── password-generator/         第一板块：全部文件只放这里
│   ├── index.html              密码生成器结构
│   ├── app.js                  事件绑定、实时生成、遮挡、复制、竞态控制
│   └── crypto.js               旧版/新版算法实现（无 DOM 依赖）
├── deploy/                     部署模板与恢复说明（不含私钥/凭据）
│   ├── nginx.conf.template     nginx 配置模板
│   └── DEPLOY.md               部署与从 GitHub 恢复步骤
├── .gitignore                  排除个人内容、证书、密钥
├── README.md                   本文档
├── HANDOFF.md                  决策记录
└── 立项书.md                    需求与验收文档
```

## 7. 从 GitHub 恢复部署步骤

适用于新机器或误删后的恢复（个人内容不在仓库中，需另行从私有备份恢复）：

1. 准备环境：安装 nginx 与 Tailscale，并确认 `ssh gz` 可免密登录、可免密 sudo。
2. 拉取代码到网站根：
   ```bash
   sudo rm -rf /var/www/html
   sudo git clone https://github.com/fergust9083/gz-intranet.git /var/www/html
   ```
3. 签发 Tailscale HTTPS 证书：
   ```bash
   cd /etc/ssl && sudo tailscale cert gz-server.tail91d850.ts.net
   ```
4. 安装 nginx 配置：将 `deploy/nginx.conf.template` 安装为站点配置（只监听 `100.121.159.73:443`，root 为 `/var/www/html`），停用旧配置，然后校验并重载：
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```
5. 收口 UFW：删除 80/tcp 与 443/tcp 的 Anywhere 规则（IPv4 与 IPv6 各一条），保留 22/tcp on tailscale0 与 8443/tcp（DERP）；用 `sudo ufw status numbered` 按编号删除最稳妥。
6. 删除公网 DNS：在域名商处删除 `suishouyiji.icu` 的 A 与 AAAA 记录。
7. 验证：公网 IP 的 80/443 应超时/拒绝；tailnet 内打开 <https://gz-server.tail91d850.ts.net/> 及 `/password-generator/` 应正常。
8. 完整逐步命令与注意事项见 `deploy/DEPLOY.md`。其中删除 `/var/www/guiyang`、`/var/www/guiyang-v3` 等破坏性操作，须发起人在场确认目录路径后再执行。

## 8. 署名与许可

- 算法出处作者：**闪闪的星／闪星空间**。
- 算法改进文章：<https://shansing.com/read/477/>（《闪星花密v2：对花密的试改进》）。
- 原站工具：<https://shansing.com/passwords/>。
- 许可：**CC BY-NC 3.0**，<https://creativecommons.org/licenses/by-nc/3.0/>。
- 花密原项目：<https://flowerpassword.com>。

### 原作者免责声明

> 成品效果（含安全性）没有保证，请谨慎使用。
