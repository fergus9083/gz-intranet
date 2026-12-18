# shellcheck 检查结论（0.10.0，2026-12-18）

## 范围

`deploy/` 与 `scripts/` 下全部 8 个 `.sh`（shebang 均为 `#!/usr/bin/env bash`）：

```
deploy/concert-tracker/backup.sh
deploy/scripts/_common.sh
deploy/scripts/deploy.sh
deploy/scripts/rollback.sh
deploy/scripts/sandbox-test.sh
deploy/software-tracker/check.sh
scripts/check-secrets.sh
scripts/screenshots.sh
```

`S7-wizard.sh` 不在本仓库（`find . -iname 'S7-wizard.sh'` 为空），未检查；若取得该文件，追加到同一命令即可。

**当前状态（复跑于方案 C 收尾后）**：原先的 4 条 findings 已被并行任务按下方建议修复；但新引入 1 条 **error 级别**的 `SC2104`，当前 `shellcheck-report.txt/json` 记录的是这一条。证据文件已更新为最新复跑结果。

## 当前要修的问题（复跑新增）

### SC2104 ×1（error）— 函数体内使用 `continue`

- 位置：`deploy/scripts/_common.sh:263`，`acquire_lock()` 内。
- 代码上下文：并行任务为修复「锁目录已建、pid 仍为空」竞态，加了临时文件 + `mv` + 校验的分支，失败时执行 `continue`：
  ```bash
  if ! printf '%s\n' "$$" >"$tmp" 2>/dev/null ||
     ! mv "$tmp" "$lock_dir/pid" 2>/dev/null ||
     [ "$(cat "$lock_dir/pid" 2>/dev/null || true)" != "$$" ]; then
    rm -f "$tmp" 2>/dev/null || true
    rmdir "$lock_dir" 2>/dev/null || true
    continue   # ← 此处不在任何 for/while/until 循环内
  fi
  ```
- 问题：`continue` 只在循环内有意义；在函数体内、循环外使用会报 `continue: only meaningful in a for, while, or until loop`（bash）并导致该函数返回非 0。此处本意是「撤回空锁后重新排队获取锁」，但代码并不在 `while ! mkdir ...` 循环里，重排队不会生效。
- 建议修法（本次未改业务代码）：把这段获取锁的尝试包进一个重试循环（例如 `while :; do ... break; done`，失败分支 `continue` 重新尝试并带次数/超时上限），或把该失败分支改为 `die`/`return 1` 由调用方重试；同时补一个针对该竞态分支的测试用例。
- 影响：shellcheck 退出码 1，CI 门禁会失败；需并行任务负责人确认并修复后复跑。

## 历史问题（已被并行任务修复，留档）

原结果：**4 条 findings**（3× SC1007 warning、1× SC2016 info）。

### SC1007 ×3（warning）— `local ... var= ...` 空格歧义

### SC1007 ×3（warning）— `local ... var= ...` 空格歧义

shellcheck 建议："Remove space after = if trying to assign a value (for empty string, use var='' ...)."

| 位置 | 原文 | 问题 | 建议修法 |
| --- | --- | --- | --- |
| `deploy/scripts/_common.sh:51:23` | `local p=$1 resolved= rest comp candidate target hops=0` | `resolved=` 后接空格，空值初始化写法有歧义 | `local p=$1 resolved='' rest comp candidate target hops=0` |
| `deploy/scripts/_common.sh:226:25` | `local lock_dir=$1 pid= waited=0 stale= got=` | `pid=` 同上 | `local lock_dir=$1 pid='' waited=0 stale='' got=''` |
| `deploy/scripts/_common.sh:226:41` | 同一行 `stale=`（以及同行 `got=`） | 空值初始化写法歧义 | 同上，把 `stale=`、`got=` 都写成 `=''` |

说明：这 3 条都是**可读性与意图明确性**，不改变运行语义——`var=` 与 `var=''` 在 `local` 中都是空字符串初始化。**当前复跑确认这 3 条已消失**：并行任务已把 `resolved=`/`pid=`/`stale=`/`got=` 改成 `=''` 形式。我未修改产品脚本。

### SC2016 ×1（info）— 单引号内的 `$BASH_VERSION`（判定为误报）

| 位置 | 原文 | shellcheck 说法 | 实际判定 |
| --- | --- | --- | --- |
| `deploy/scripts/sandbox-test.sh:403:31` | `BASH32_VERSION=$("$BASH32" -c 'printf %s "$BASH_VERSION"' 2>/dev/null \|\| true)` | Expressions don't expand in single quotes | **有意为之**：该字符串交给子 bash（`/bin/bash -c`）执行，希望由子 bash 展开 `$BASH_VERSION`，而不是父 shell。若改成双引号会提前在父 shell 展开，得到父 shell 版本，测试失效。 |

建议：不改逻辑；如要让 CI 干净，可在该行上方加带理由的抑制注释（**当前复跑确认该注释已被并行任务加上，此条已消失**）：

```bash
# shellcheck disable=SC2016  # 故意用单引号：让 /bin/bash 3.2 子进程展开 $BASH_VERSION
BASH32_VERSION=$("$BASH32" -c 'printf %s "$BASH_VERSION"' 2>/dev/null || true)
```

## 无发现的文件

`deploy/concert-tracker/backup.sh`、`deploy/scripts/deploy.sh`、`deploy/scripts/rollback.sh`、`deploy/software-tracker/check.sh`、`scripts/check-secrets.sh`、`scripts/screenshots.sh` — 0 findings。

## 复现

```bash
TMP=$(mktemp -d); cd "$TMP"
curl -fsSL -o sc.txz https://github.com/koalaman/shellcheck/releases/download/v0.10.0/shellcheck-v0.10.0.darwin.aarch64.tar.xz
tar -xJf sc.txz
cd /path/to/gz-intranet
"$TMP/shellcheck-v0.10.0/shellcheck" \
  deploy/concert-tracker/backup.sh deploy/scripts/_common.sh deploy/scripts/deploy.sh \
  deploy/scripts/rollback.sh deploy/scripts/sandbox-test.sh deploy/software-tracker/check.sh \
  scripts/check-secrets.sh scripts/screenshots.sh
```

> 注意：macOS 无 brew 时可直接用上述 GitHub release 二进制；zsh 下不要把文件列表放进未加引号的变量（zsh 默认不按空格分词），应像上面显式列出路径。
