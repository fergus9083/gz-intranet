# S8 GitHub 建仓与推送记录

## 1. 执行前校验（GitHub 登录状态）

执行 S8 前重新实测 `gh auth status`：

- 输出含 `Logged in to github.com account fergus9083 (keyring)`；
- Active account: true；Git operations protocol: https；
- Token scopes: `delete_repo, gist, read:org, repo, workflow`。

**token 值未被记录到任何文件、仓库或对话**（`gh auth status` 中的 token 仅以掩码形式显示，未复制粘贴）。满足前置条件。

### 账号名差异说明（重要）

项目文档（`立项书.md`、`README.md`、`deploy/DEPLOY.md`、执行蓝图）统一写作 `fergust9083`（含字母 t），
但实测本机已登录且真实存在的 GitHub 账号为 `fergus9083`（无字母 t）。核验依据：

- `gh api user --jq .login` → `fergus9083`
- `gh api user --jq .html_url` → `https://github.com/fergus9083`
- `gh api users/fergust9083` → HTTP 404 `Not Found`（该账号不存在，无法在其下建仓）

因此本次建仓在**实际登录且真实存在的账号 `fergus9083`** 下完成；这是项目文档中的拼写差异，
并非换用他人账号。后续 S9 在服务器 clone 时，实际 clone URL 应为
`https://github.com/fergus9083/gz-intranet.git`（文档中的 `fergust9083` 形式不可用），
建议由发起人在后续阶段统一订正文档中的仓库地址拼写。

---

## 2. 仓库信息

| 项 | 值 |
| --- | --- |
| 仓库 URL | `https://github.com/fergus9083/gz-intranet` |
| 名称 | `gz-intranet` |
| 可见性 | PUBLIC（`isPrivate=false`） |
| 发布时间 | 2026-12-14 03:53:46 CST |
| 站点内容发布 commit 短哈希 | `8dc08ef`（首次推送的站点内容提交） |
| 提交信息 | `初始提交：广州服务器内网化导航站与密码生成器` |
| 本记录文件 | 以追加提交纳入仓库，保证工作区干净（见 `git log`） |
| 默认分支 | `main` |

实测 `gh repo view fergus9083/gz-intranet --json name,visibility,isPrivate` 返回：

```json
{"isPrivate":false,"name":"gz-intranet","url":"https://github.com/fergus9083/gz-intranet","visibility":"PUBLIC"}
```

建仓与推送命令：`gh repo create gz-intranet --public --source=. --remote=origin --push`
返回 `https://github.com/fergus9083/gz-intranet`，并输出 `[new branch] HEAD -> main`，推送成功。

---

## 3. 远端仓库树核对（13/13 全部存在）

`gh api repos/fergus9083/gz-intranet/git/trees/main?recursive=1` 的 blob 清单：

| 序号 | 路径 | 结果 |
| --- | --- | --- |
| 1 | `index.html` | ✅ |
| 2 | `assets/css/base.css` | ✅ |
| 3 | `password-generator/index.html` | ✅ |
| 4 | `password-generator/app.js` | ✅ |
| 5 | `password-generator/crypto.js` | ✅ |
| 6 | `.gitignore` | ✅ |
| 7 | `README.md` | ✅ |
| 8 | `deploy/nginx.conf.template` | ✅ |
| 9 | `deploy/DEPLOY.md` | ✅ |
| 10 | `deploy/本地验收记录.md` | ✅ |
| 11 | `deploy/服务器变更记录.md` | ✅ |
| 12 | `HANDOFF.md` | ✅ |
| 13 | `立项书.md` | ✅ |

---

## 4. 敏感信息与个人内容核对

### 4.1 禁止入仓的文件类型

- `git ls-files` 检索 `\.(key|crt|pem)$` 与 `(^|/)(content|private|data)/`：结果 **none（无匹配）**。
- 远端仓库树中不存在 `*.key`、`*.crt`、`*.pem` 文件，也不存在 `/content/`、`/private/`、`/data/` 下文件。

### 4.2 凭据明文值检索

对仓库全部受控文件执行 `git grep`：

- 值形态检索（`gho_` + ≥10 位字符、`ghp_` + ≥10 位字符、`github_pat_` + ≥10 位字符、
  `-----BEGIN ... PRIVATE KEY-----`）：**none（无匹配）**。
- 字面词检索命中的是文档中的**安全说明文字**（如 HANDOFF.md、README 邻文中
  「不含证书私钥与 token」「不把 token 贴进对话」、`deploy/本地验收记录.md` 第 4 节
  自我核对表中的检索式文字 `gho_` / `BEGIN PRIVATE KEY` 等），均为描述性文字，
  **不是任何真实 token 或私钥值**。

### 4.3 个人内容核对

- 项目根下 `生日提醒系统/`、`软件追踪系统/` 为空目录，git 不跟踪空目录，未进入仓库；
- `.DS_Store` 已被 `.gitignore` 忽略，未进入仓库；
- 未提交任何凭据、证书私钥或个人内容。

**核对结论：未提交任何凭据/个人内容。**

---

## 5. 本地 Git 状态核对

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| 工作区干净 | `git status --porcelain` | 输出为空 ✅ |
| 存在提交 | `git log -1 --oneline` | `8dc08ef 初始提交：广州服务器内网化导航站与密码生成器` ✅ |
| 远端指向 | `git remote -v` | `origin https://github.com/fergus9083/gz-intranet.git (fetch/push)` ✅ |

---

## 6. 边界遵守情况

- 未在服务器上执行 clone（留给 S9）；
- 未执行删仓等不可逆操作，未做 DNS 操作；
- 未修改 S1–S5 的代码/页面/文档内容（仅新增本记录文件）。

## 7. 阶段结论

S8 全部验收项核对通过：仓库已建为 PUBLIC、13 个必需文件全部在远端、
本地工作区干净且有提交、远端指向正确、未提交任何凭据/个人内容。
（唯一差异为账号拼写 `fergust9083` → 实际 `fergus9083`，已在第 1 节说明。）

**DONE**
