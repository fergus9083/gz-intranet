# PJ3 遗留检查补齐（2026-12-18）

本目录记录用户决定「PJ3 投入资源补齐遗留检查」后，**本次实际执行**的两项自动检查（axe CLI / shellcheck），以及**本环境无法执行**、改为产出可执行清单的两项（真机 reduced-motion / GPU、证书到期续期）。

> **最新状态（方案 C 重建后复验）**：请先看 **[`pj1c-recheck.md`](pj1c-recheck.md)**。它覆盖本文件下方「重建前基线」结论：新 dist 在少量城市场景下 0 violations，但 **29 城压力数据下发现 1 条 WCAG 2.1 A 违规 `scrollable-region-focusable`**（城市图表容器可滚动但键盘不可达），并含 375×812 真视口的截图与 DOM 证据。
>
> 边界遵守情况：未改 `package.json` / `package-lock.json`、未改业务代码；axe 与 shellcheck 均装在临时目录一次性使用；未 push、未部署、未读取或写入任何密钥明文；本目录只新增文档与检查结果。

## 1. 环境与工具（一次性、临时目录）

| 项 | 值 |
| --- | --- |
| 本机 | macOS arm64；Node `v24.24.0`；npm `11.21.3`；Python 3.9.6（仅用于起静态服务器） |
| 浏览器 | Google Chrome `159.0.8154.110`（`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`） |
| axe CLI | `@axe-core/cli@4.10.2`（内含 axe-core `4.10.3`），装在临时目录，未进仓库 |
| ChromeDriver | `159.0.8154.107`（随 chromedriver 包下载，与 Chrome 同分支 8154） |
| shellcheck | `0.10.0`（GitHub release `shellcheck-v0.10.0.darwin.aarch64.tar.xz`，临时目录） |
| 检查对象 | 新侧构建产物 `dist/concert-tracker/index.html`（配脱敏演示数据）；旧侧 `concert-tracker/index.html`、`concert-tracker/following.html` |
| 规则集 | `--tags wcag2a,wcag2aa,wcag21a,wcag21aa`（WCAG 2.1 AA） |

临时工作目录：`/private/var/folders/xh/sznz97qd4k9cxf8r2myt62tm0000gn/T/opencode/pj3-audit-2026`（本次运行结束即弃用，不作为长期依赖）。

## 2. 结果总览（重建前基线；新产物结论见 `pj1c-recheck.md`）

| 检查 | 目标 | 结果 | 证据 |
| --- | --- | --- | --- |
| axe CLI（WCAG 2.1 AA） | 新侧演唱会行程页（构建产物 + 演示数据） | **0 violations**；29 passes、2 incomplete、32 inapplicable | [`axe-concert-tracker-wcag21aa.json`](axe-concert-tracker-wcag21aa.json) |
| axe CLI（同上，请求 375×812 窗口） | 新侧演唱会行程页 | **0 violations**；2 incomplete（CLI 未生效窗口尺寸，窗口仍 756×413，见下） | [`axe-concert-tracker-wcag21aa-mobile.json`](axe-concert-tracker-wcag21aa-mobile.json) |
| axe CLI（WCAG 2.1 AA） | 旧侧追踪页 `concert-tracker/index.html` | **0 violations**；8 passes、0 incomplete | [`axe-legacy-index-wcag21aa.json`](axe-legacy-index-wcag21aa.json) |
| axe CLI（WCAG 2.1 AA） | 旧侧关注列表 `concert-tracker/following.html` | **0 violations**；11 passes、0 incomplete | [`axe-legacy-following-wcag21aa.json`](axe-legacy-following-wcag21aa.json) |
| shellcheck 0.10.0 | `deploy/` 与 `scripts/` 下 8 个 `.sh` | 基线 4 findings（3× SC1007、1× SC2016）已被并行任务修复；**复跑新增 1 条 error：SC2104**（`_common.sh` 函数内 `continue`） | [`shellcheck-report.txt`](shellcheck-report.txt) / [`shellcheck-report.json`](shellcheck-report.json) / [`shellcheck-findings.md`](shellcheck-findings.md) |

运行日志：[`axe-run-logs.txt`](axe-run-logs.txt)。详细解读与建议见 [`axe-findings.md`](axe-findings.md)、[`shellcheck-findings.md`](shellcheck-findings.md)。

> **重要前提 / 时效（已闭环）**：本表跑的是检查开始时已有的 `dist/concert-tracker/index.html`（构建产物时间 2026-12-18 12:52），属**重建前基线**。PJ1 方案 C 已在 13:41 重新构建，新产物的 axe 复验、29 城压力场景与 375px 真视口结果见 **[`pj1c-recheck.md`](pj1c-recheck.md)**；旧侧两个页面不受方案 C 影响。

### 需注意的两点

1. `--chrome-options="--window-size=375,812"` 未改变 axe 报告里的 `windowWidth/windowHeight`（仍 756×413），因此"移动端窗口"那次不能当作 375px 布局的独立证明；375px 的既有证据仍是 [`docs/visual-verification-concert-tracker.md`](../visual-verification-concert-tracker.md) §4 的截图与触控/横向滚动实测。
2. 自动检查只覆盖 axe 可判定部分（官方说明约 20%–50% 问题可自动发现）。`aria-prohibited-attr` 与 `color-contrast` 两条为 **incomplete（需人工判定）**，不是通过；见 [`axe-findings.md`](axe-findings.md)。

## 3. 本环境无法执行、已改为可执行计划的部分

- 真机 reduced-motion 系统开关与 GPU 合成帧率：**未执行**（本环境无 iOS/Android 真机、无系统开关与真机 GPU 性能采集）。清单见 [`reduced-motion-gpu-checklist.md`](reduced-motion-gpu-checklist.md)；判定状态为「待真机」，未记通过。
- 证书 2027-03-13 到期续期：**未续期、未触碰凭据**。按既有决定 A（到期后只用 80 HTTP）产出时间点/命令/检查方式，见 [`certificate-renewal-plan.md`](certificate-renewal-plan.md)。

## 4. 本地复现命令

> 以下用 `$TMP` 代表任一临时目录；命令均不写入仓库 `package.json`。

```bash
# 0) 一次性安装工具（临时目录）
TMP=$(mktemp -d)
mkdir -p "$TMP/axe" "$TMP/shellcheck"
printf '{"name":"pj3-axe-audit","private":true,"version":"1.0.0"}\n' > "$TMP/axe/package.json"
(cd "$TMP/axe" && npm install --no-audit --no-fund @axe-core/cli@4.10.2)
curl -fsSL -o "$TMP/shellcheck/sc.txz" \
  https://github.com/koalaman/shellcheck/releases/download/v0.10.0/shellcheck-v0.10.0.darwin.aarch64.tar.xz
(cd "$TMP/shellcheck" && tar -xJf sc.txz)

# 1) 准备本地站点：新侧构建产物 + 脱敏演示数据（演示 JSON 不入库）
REPO=/path/to/gz-intranet
cp -a "$REPO/dist/." "$TMP/site/"
mkdir -p "$TMP/site/concert-tracker/data"
cp "$REPO/演唱会行程跟踪/data/artists.json" "$TMP/site/concert-tracker/data/artists.json"
# status.json / history.json 用 tests/fixtures 或自建脱敏事件（见本报告 axe JSON 的 url 字段）
python3 -m http.server 4357 --bind 127.0.0.1 --directory "$TMP/site" &

# 2) axe（WCAG 2.1 AA，注意 --save 需用相对文件名）
cd "$TMP"
"$TMP/axe/node_modules/.bin/axe" http://127.0.0.1:4357/concert-tracker/ \
  --tags wcag2a,wcag2aa,wcag21a,wcag21aa --load-delay 3000 --timeout 120 \
  --chrome-path "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --chromedriver-path "$TMP/axe/node_modules/chromedriver/lib/chromedriver/chromedriver" \
  --save axe-result.json --exit

# 3) shellcheck（zsh 下不要依赖变量分词，直接列出文件）
cd "$REPO"
"$TMP/shellcheck/shellcheck-v0.10.0/shellcheck" \
  deploy/concert-tracker/backup.sh deploy/scripts/_common.sh deploy/scripts/deploy.sh \
  deploy/scripts/rollback.sh deploy/scripts/sandbox-test.sh deploy/software-tracker/check.sh \
  scripts/check-secrets.sh scripts/screenshots.sh
```

`S7-wizard.sh` 不在本仓库（`find . -iname 'S7-wizard.sh'` 为空；相关 wizard 日志属 run 记录、不随公开仓库发布），因此本次未检查该文件；若日后在服务器上取到，按同一条 shellcheck 命令追加路径即可。
