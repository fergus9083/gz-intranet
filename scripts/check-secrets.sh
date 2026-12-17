#!/usr/bin/env bash
# 机械密钥扫描：当前跟踪文件 + 全部历史新增行。
# 只输出命中的 文件:行号 / 提交，不打印命中内容（避免二次泄露）。
# 排除：锁文件（体积大且全是哈希）、扫描器自身（正则源码会自匹配）。
set -u

regex='(-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})'
# 锁文件体积大但并非整文件排除：只扫「凭证形状」的窄模式。
lock_regex='(_authToken|://[^/[:space:]]+:[^@[:space:]]+@)'
bad=0

# 自检：合成样例必须被同一正则命中；正则被改坏时直接报错，而不是静默放行。
sample="ghp_$(printf 'a%.0s' $(seq 1 36))"
if ! printf '%s\n' "$sample" | grep -Eq "$regex"; then
  echo 'check-secrets: 自检失败（正则没拦住合成样例）' >&2
  exit 2
fi
lock_sample='https://user:secret@example.com/pkg.tgz'
if ! printf '%s\n' "$lock_sample" | grep -Eq "$lock_regex"; then
  echo 'check-secrets: 锁文件正则自检失败' >&2
  exit 2
fi

report() { # <来源>：从 stdin 读命中行
  local source=$1 line
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    echo "check-secrets: ${source}：${line}"
    bad=1
  done
}

report '跟踪文件命中' < <(
  git grep -nE "$regex" -- . ':!package-lock.json' ':!scripts/check-secrets.sh' |
    sed -E 's/^([^:]+:[0-9]+):.*/\1/'
)

# 历史只看新增行；只报所属提交，不回显内容。
report '历史命中' < <(
  git log -p --all --format='@@COMMIT %h' -- . ':!package-lock.json' ':!scripts/check-secrets.sh' |
    grep -E "^(@@COMMIT |\+.*${regex})" |
    awk '/^@@COMMIT / { pending = $0; next } { if (pending != "") { print pending; pending = "" } }'
)

# 锁文件：窄模式（凭证形状），不排除整文件。
report '锁文件命中' < <(
  git grep -nE "$lock_regex" -- package-lock.json |
    sed -E 's/^([^:]+:[0-9]+):.*/\1/'
)

if [ "$bad" -eq 0 ]; then
  echo 'check-secrets: 干净（跟踪文件与历史均无命中）'
fi
exit "$bad"
