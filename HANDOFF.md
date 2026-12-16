# 交接文档：广州服务器内网化改造 · 子项目 1（密码生成器）

> **历史文档（S8 注记，2026-12-16）**：这是本子项目开始前的手写交接，其中 Tailscale IP `100.121.159.73`、`443` 监听等内容已被现网取代。当前地址与部署方式以 `README.md`、`deploy/DEPLOY.md`、`deploy/nginx/csp-report-only.md` 为准：HTTP `http://10.144.144.254/`，HTTPS `https://10.144.144.254:8443/`（没有 443）。

本文档可独立阅读，不依赖聊天记录。它记录已核实的事实、已确认的决策、开放项与责任人，以及实施与验收顺序。

## 1. 背景与目标

- 把广州服务器从对外网站改为 Tailscale 内网专属站点，只有用户自己的 iPhone 等 tailnet 设备能访问。
- 服务器上陆续放多个个人内容板块；首页是导航页，点卡片进入各板块。
- 第一个板块：密码生成器（基于花密 / 闪星花密 v2）。它只是这个内网框架的一个子项目。
- 本轮交付边界：先完成设计并产出本文档；随后按本文档实施（本地文件 → 服务器部署 → GitHub 公开仓库）。

## 2. 已核实的事实

### 2.1 参考来源与算法

- 文章：https://shansing.com/read/477/ 《闪星花密v2：对花密的试改进》，作者「闪闪的星」/闪星空间，CC BY-NC 3.0，原文地址 http://creativecommons.org/licenses/by-nc/3.0/ 。
- 在线工具：https://shansing.com/passwords/ ，页面含「隐藏部分最终密码」「复制扩展长度（高级）」「使用闪星花密v2算法」三个勾选框。
- 旧版（原版花密）算法（原文 JS）：`HMAC-MD5(password, key)` → 再分别以 `snow` 与 `kise` 派生 md5two/md5three；md5two 的 32 位十六进制串是主体，md5three 决定大小写（字符表 `01279abe`）；取 16 位时首位非字母则替换为 `K`。HMAC 的 key 是「区分代号」，message 是「记忆密码」。
- 新版（闪星花密 v2）算法（原文 JS）：`HMAC-SHA256(key, password)`，再以盐 `ShansingPv2` 做第二次 HMAC-SHA256；取前 12 字节做 Base64 得 16 字符；首位按规则映射为 `!@#$%` 之一；`+` 替换为 `/`、`/` 替换为 `\`。
- 原作者声明：成品效果（含安全性）没有保证，请谨慎使用；算法按 CC BY-NC 3.0 署名转载。

### 2.2 本地环境

- 工作目录：`/Users/fergus/Documents/opencode/广州服务器内网化改造`，开始时为空目录。
- SSH alias `gz` → `100.121.159.73`，用户 `ubuntu`，密钥 `~/.ssh/id_ed25519`。
- git 已安装，credential helper 为 `osxkeychain`；`gh` 2.107.0 已由 AI 从 GitHub 官方 release 安装到 `~/.local/bin/gh`（该目录在 PATH 中）；`brew` 未安装；安装时钥匙串无 github.com 凭据，本机尚未登录 GitHub。

### 2.3 服务器现状（gz）

- Ubuntu 26.10，hostname `VM-0-8-ubuntu`；nginx 已安装并 active；caddy 未启用。
- Tailscale 节点：`gz-server 100.121.159.73`（Linux，本机）；`fergusmac-mini 100.109.134.25`（macOS，active，relay 经 gz）；`node 100.64.112.123`（iOS，tagged-devices）；`panstar-1 100.103.194.21`。本机 Tailscale DNSName：`gz-server.tail91d850.ts.net.`
- nginx 配置 `/etc/nginx/sites-enabled/guiyang` → `/etc/nginx/sites-available/guiyang`：`server_name www.suishouyiji.icu suishouyiji.icu _; root /var/www/guiyang-v3;`；443 使用 Let's Encrypt 证书 `/etc/letsencrypt/live/www.suishouyiji.icu/fullchain.pem` 与 `privkey.pem`；80 端口做跳转/404。
- nginx 监听 `0.0.0.0:80` 与 `0.0.0.0:443`。
- `/var/www` 内容：`guiyang/`（root 拥有）与 `guiyang-v3/`（ubuntu 拥有）各含 `index.html / guide.html / tickets.html / assets/ / data/`；当前网站根是 `guiyang-v3/`，其 `index.html` 标题为「行程｜贵阳旅行行程」，三个页签「行程 / 票务预约 / 精编正文」，内容来自 B 站阿眯 sn 贵阳攻略整理，快照 2026-12-13。`html/`（root 拥有）只有 nginx 默认页 `index.nginx-debian.html`。这几个目录都不是 git 仓库。
- UFW active：`22/tcp on tailscale0 ALLOW`、`80/tcp ALLOW Anywhere`、`443/tcp ALLOW Anywhere`、`8443/tcp ALLOW Anywhere`（自定义 DERP），以及对应 v6 规则。
- `sudo -n true` 成功：ubuntu 用户可免密 sudo。
- `tailscale cert list` 为空：尚未签发 Tailscale HTTPS 证书。

## 3. 已确认的决策

- **D1 交付范围**：导航首页 + 密码生成器页；纯静态 HTML/CSS/JS，无框架、无数据库；本地产出后部署到内网服务器，并建公开 GitHub 仓库。
- **D2 目录**：工作区根建 `password-generator/`，密码生成器的全部文件只放这个子文件夹；导航页 `index.html` 位于工作区根（框架层，不进子文件夹）。
- **D3 导航页首版**：只放一个「密码生成器」卡片（标题 + 一句话说明 + 进入按钮），不放假占位板块。
- **D4 后续板块约定**：每个新板块一个子文件夹（如 `xxx/`），导航页加一张卡片，共用一份 `assets/css/base.css`。
- **D5 档位**：12 / 16 / 20 / 24 / 32 位五个预设按钮；下方数字框范围 4–32，超出自动夹到 32；默认 16 位。
- **D6 长度语义**：数字框数值等于最终密码的准确字符数，两种算法都严格保证。
- **D7 版本**：旧版＝原版花密（HMAC-MD5），新版＝闪星花密 v2（HMAC-SHA256）；默认选中新版；顶部「旧版｜新版」分段按钮切换。
- **D8 哈希实现**：旧版用内联纯 JS 的 HMAC-MD5（Web Crypto 不支持 MD5）；新版用浏览器内置 Web Crypto 的 HMAC-SHA256；两者都不引外部依赖。
- **D9 遮挡**：默认开启，保留首尾各 3 位、中间全部替换为 `•`；勾选框可关闭遮挡。
- **D10 复制**：只有一个「复制」按钮，始终复制完整未遮挡密码，并显示「已复制」反馈。
- **D11 生成时机**：输入变化即实时生成；不做持久化，刷新页面清空所有输入。
- **D12 安全**：记忆密码、区分代号和生成的密码只在浏览器端处理，不上传服务器；网页代码本身按 D19 公开托管；不引任何外部 CDN 或统计脚本；README 注明算法出处，按 CC BY-NC 3.0 署名，并保留原作者「效果无保证」的免责声明。
- **D13 README**：完整中文版，含项目定位与用途、旧版/新版对比表、功能清单、逐步使用说明、安全说明、从 GitHub 恢复的步骤、署名与许可证、免责声明。
- **D14 删除**：服务器上 `/var/www/guiyang` 与 `/var/www/guiyang-v3` 全部删除，不留备份。
- **D15 网站根**：删除后以 `/var/www/html` 作为 nginx root。
- **D16 内网化**：nginx 改为只监听 Tailscale IP `100.121.159.73:443`；申请并使用 Tailscale HTTPS 证书 `gz-server.tail91d850.ts.net`；停用 80 端口和公网域名证书；UFW 删除 80/tcp 与 443/tcp 的 Anywhere 规则，保留 Tailscale 上的 SSH 与 8443 DERP 规则。
- **D17 域名**：在域名商处删除 `suishouyiji.icu` 的 A/AAAA 记录。
- **D18 访问地址**：`https://gz-server.tail91d850.ts.net/`，密码生成器在 `/password-generator/`。
- **D19 GitHub 仓库**：公开仓库名 `gz-intranet`；只放代码与框架骨架（导航页、密码生成器、`deploy/`），个人内容目录用 `.gitignore` 排除，绝不上传。
- **D20 deploy 目录**：放 nginx 配置模板与部署/恢复说明，不含证书私钥与 token。
- **D21 GitHub 授权**：`gh` 2.107.0 已由 AI 从 GitHub 官方 release 安装到 `~/.local/bin/gh`；用户在自己终端运行 `gh auth login --web` 完成浏览器授权；token 存 macOS 钥匙串，AI 不接触明文。
- **D22 GitHub 操作范围**：整个 GitHub 账号的所有操作由 AI 负责（建仓、push、issue/PR 回复、设置、删仓等）。

## 4. 开放项与责任人

- **Owner 用户**：在本机终端运行 `gh auth login --web` 完成 GitHub 浏览器授权；不把 token 贴进对话。
- **Owner 用户**：在域名商处删除 `suishouyiji.icu` 的 A/AAAA 记录。
- **Owner AI**：安装 `gh`；创建 `gz-intranet` 公开仓库；推送代码；处理该账号全部 issue/PR 与仓库维护。
- **Owner AI**：实现细节（空输入提示、遮挡切换后刷新、Base64 长度边界、与参考站输出对齐的测试向量）由 AI 在实现时确定，并写入代码注释与 README。

## 5. 实施顺序（Owner AI）

1. 在本地工作区根创建 `index.html`（导航页）、`password-generator/`（密码生成器全部文件）、`deploy/`（nginx 模板与部署说明）、`.gitignore`、完整中文 `README.md`。
2. 实现两种算法与全部交互（档位、数字框、默认 16 位、默认新版、实时生成、遮挡、复制反馈、不持久化），用参考站输出做测试向量核对。
3. 在 gz 上删除 `/var/www/guiyang` 与 `/var/www/guiyang-v3`，清空 `/var/www/html`。
4. 改 nginx：只监听 `100.121.159.73:443`，签发并配置 Tailscale 证书，停用 80 与公网证书，conf 放入 `deploy/`。
5. 改 UFW：删除 80/tcp 与 443/tcp 的 Anywhere 规则，保留 Tailscale SSH 与 8443 DERP。
6. 用户完成 `gh auth login --web` 后，创建 `gz-intranet` 公开仓库并推送。
7. 在服务器上 `git clone` 仓库到 `/var/www/html`，验证内网访问。

## 6. 验收标准（Owner AI）

- iPhone 通过 Tailscale 访问 `https://gz-server.tail91d850.ts.net/` 能看到只有一个卡片的导航页，点击进入密码生成器。
- 公网 IP 的 80/443 端口不再可达；nginx 只在 Tailscale IP 的 443 上监听；UFW 无 80/443 的 Anywhere 规则且 8443 DERP 仍在。
- 密码生成器：默认新版、默认 16 位；12/16/20/24/32 档位与 4–32 数字框可用；输入变化实时生成；遮挡默认开且可关闭；复制按钮总是复制完整密码并显示「已复制」；刷新后输入清空；页面无外部 CDN/统计请求。
- 服务器上 `/var/www` 下不再有 `guiyang` 与 `guiyang-v3`；网站根为 `/var/www/html`。
- `gz-intranet` 仓库公开，README 完整，`deploy/` 无私钥与 token，个人内容未进入仓库。
