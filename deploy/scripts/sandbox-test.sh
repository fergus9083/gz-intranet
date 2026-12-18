#!/usr/bin/env bash
# sandbox-test.sh - 在 mktemp 沙箱中模拟 deploy.sh + rollback.sh。
# 不需要 sudo、不接触真实 nginx / 站点目录；用 mock NGINX_BIN 记录 -t / -s reload。
#
# 覆盖：
#   1. 部署替换新侧产物（含 --delete 仅作用于新侧）
#   2. 旧侧目录零改动
#   3. 回滚恢复备份内容
#   4. nginx -t 失败时自动回滚，且 latest 指回上一份可用备份
#
# 用法：bash deploy/scripts/sandbox-test.sh
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SANDBOX=$(mktemp -d "${TMPDIR:-/tmp}/intranet-nav-sandbox.XXXXXX")
cleanup() { rm -rf "$SANDBOX"; }
trap cleanup EXIT

OLD_ROOT=$SANDBOX/var/www/html
BASE_ROOT=$SANDBOX/var/www/base
BACKUP_ROOT=$SANDBOX/var/backups/intranet-nav-base
DIST_DIR=$SANDBOX/dist
NGINX_LOG=$SANDBOX/nginx.log
NGINX_BIN=$SANDBOX/bin/nginx
FAIL_NGINX_TEST=$SANDBOX/fail-nginx-test
export NGINX_LOG FAIL_NGINX_TEST

pass=0
ok() {
  pass=$((pass + 1))
  printf 'PASS %s\n' "$*"
}
fail() {
  printf 'FAIL %s\n' "$*" >&2
  exit 1
}
check_eq() { # 期望 实际 描述
  [ "$1" = "$2" ] || fail "$3（期望：$1，实际：$2）"
  ok "$3"
}
check_file() { # 路径 描述
  [ -e "$1" ] || fail "$2（不存在：$1）"
  ok "$2"
}
check_absent() { # 路径 描述
  [ ! -e "$1" ] || fail "$2（不应存在：$1）"
  ok "$2"
}

snapshot() {
  (cd "$1" && find . -type f | LC_ALL=C sort | while IFS= read -r f; do
    printf '%s ' "$f"
    cksum <"$f"
  done)
}

run_deploy() {
  env BASE_ROOT="$BASE_ROOT" BACKUP_ROOT="$BACKUP_ROOT" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$DIST_DIR" NGINX_BIN="$NGINX_BIN" bash "$SCRIPT_DIR/deploy.sh"
}
run_rollback() {
  env BASE_ROOT="$BASE_ROOT" BACKUP_ROOT="$BACKUP_ROOT" LEGACY_ROOT="$OLD_ROOT" \
    NGINX_BIN="$NGINX_BIN" bash "$SCRIPT_DIR/rollback.sh" "$@"
}

mkdir -p "$OLD_ROOT/assets" "$BASE_ROOT/_astro" "$DIST_DIR/_astro" "$(dirname "$NGINX_BIN")"
printf 'legacy entry\n' >"$OLD_ROOT/index.html"
printf 'legacy css\n' >"$OLD_ROOT/assets/base.css"
printf 'old base v1\n' >"$BASE_ROOT/index.html"
printf 'stale asset\n' >"$BASE_ROOT/_astro/old.css"
printf 'new base v2\n' >"$DIST_DIR/index.html"
printf 'new hashed asset\n' >"$DIST_DIR/_astro/new.abc123.css"

# mock nginx：记录调用；FAIL_NGINX_TEST 存在时让 -t 失败
cat >"$NGINX_BIN" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$NGINX_LOG"
if [ "${1:-}" = "-t" ] && [ -e "$FAIL_NGINX_TEST" ]; then
  echo 'nginx: [emerg] mock config error' >&2
  exit 1
fi
exit 0
MOCK
chmod +x "$NGINX_BIN"

old_snapshot=$(snapshot "$OLD_ROOT")

echo "== 1. 模拟部署 =="
run_deploy
check_eq "new base v2" "$(cat "$BASE_ROOT/index.html")" "新侧入口页被替换"
check_file "$BASE_ROOT/_astro/new.abc123.css" "新哈希资源已上线"
check_absent "$BASE_ROOT/_astro/old.css" "新侧旧资源被 --delete 清理"
check_eq "$old_snapshot" "$(snapshot "$OLD_ROOT")" "旧侧目录零改动"
grep -q -- '-t' "$NGINX_LOG" || fail "mock nginx 未收到 -t"
grep -q -- '-s reload' "$NGINX_LOG" || fail "mock nginx 未收到 -s reload"
ok "nginx -t 通过后才 reload"

first_backup=$(readlink "$BACKUP_ROOT/latest")
check_file "$BACKUP_ROOT/$first_backup/index.html" "部署前新侧已备份"
check_eq "old base v1" "$(cat "$BACKUP_ROOT/$first_backup/index.html")" "备份内容为部署前版本"

echo "== 2. 模拟回滚 =="
run_rollback
check_eq "old base v1" "$(cat "$BASE_ROOT/index.html")" "回滚恢复入口页"
check_file "$BASE_ROOT/_astro/old.css" "回滚恢复旧资源"
check_absent "$BASE_ROOT/_astro/new.abc123.css" "回滚移除部署新增资源"
check_eq "$old_snapshot" "$(snapshot "$OLD_ROOT")" "回滚后旧侧仍零改动"

echo "== 2b. 回滚目标不能是备份根 =="
if run_rollback "$BACKUP_ROOT" >/dev/null 2>&1; then
  fail "回滚目标为备份根时应拒绝"
fi
ok "回滚目标为备份根时被拒绝"
latest_target=$(readlink "$BACKUP_ROOT/latest")
rm -f "$BACKUP_ROOT/latest"
ln -s . "$BACKUP_ROOT/latest"
if run_rollback >/dev/null 2>&1; then
  fail "latest 指向备份根自身时应拒绝"
fi
ok "latest 指向备份根自身时被拒绝"
rm -f "$BACKUP_ROOT/latest"
ln -s "$latest_target" "$BACKUP_ROOT/latest"

echo "== 3. nginx -t 失败自动回滚 =="
touch "$FAIL_NGINX_TEST"
printf 'broken v3\n' >"$DIST_DIR/index.html"
if run_deploy >/dev/null 2>&1; then
  fail "nginx -t 失败时 deploy.sh 应返回非 0"
fi
ok "nginx -t 失败时 deploy.sh 返回非 0"
check_eq "old base v1" "$(cat "$BASE_ROOT/index.html")" "失败部署已自动回滚"
check_eq "$first_backup" "$(readlink "$BACKUP_ROOT/latest")" "latest 指回上一份可用备份"
check_eq "$old_snapshot" "$(snapshot "$OLD_ROOT")" "失败部署后旧侧仍零改动"
rm -f "$FAIL_NGINX_TEST"

echo "== 4. 护栏：拒绝与旧侧重叠的 BASE_ROOT =="
if env BASE_ROOT="$SANDBOX/var/www" BACKUP_ROOT="$BACKUP_ROOT" LEGACY_ROOT="$OLD_ROOT" \
  DIST_DIR="$DIST_DIR" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  fail "BASE_ROOT 是旧侧上级目录时应拒绝"
fi
ok "BASE_ROOT 与旧侧重叠时被拒绝"

echo "== 4b. 护栏：拒绝符号链接的新侧 =="
ln -s "$SANDBOX/var/www/html" "$SANDBOX/var/www/base-link"
if env BASE_ROOT="$SANDBOX/var/www/base-link" BACKUP_ROOT="$SANDBOX/var/backups/link-case" \
  LEGACY_ROOT="$OLD_ROOT" DIST_DIR="$DIST_DIR" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  fail "BASE_ROOT 是符号链接时应拒绝"
fi
ok "BASE_ROOT 是符号链接时被拒绝"

echo "== 4c. 护栏：拒绝 BACKUP_ROOT 是旧侧祖先 =="
if env BASE_ROOT="$SANDBOX/other/base" BACKUP_ROOT="$SANDBOX/var/www" \
  LEGACY_ROOT="$OLD_ROOT" DIST_DIR="$DIST_DIR" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  fail "BACKUP_ROOT 是旧侧祖先时应拒绝"
fi
ok "BACKUP_ROOT 是旧侧祖先时被拒绝"

echo "== 5. 首次部署（新侧不存在）回滚为空基线 =="
OLD_ROOT=$SANDBOX/empty/html
BASE_ROOT=$SANDBOX/empty/base
BACKUP_ROOT=$SANDBOX/empty/backups
DIST_DIR=$SANDBOX/empty/dist
mkdir -p "$OLD_ROOT" "$DIST_DIR"
printf 'legacy empty-case\n' >"$OLD_ROOT/index.html"
printf 'first deploy\n' >"$DIST_DIR/index.html"
run_deploy >/dev/null
check_eq "first deploy" "$(cat "$BASE_ROOT/index.html")" "首次部署上线"
run_rollback >/dev/null
if [ -n "$(ls -A "$BASE_ROOT" 2>/dev/null)" ]; then
  fail "空基线回滚应清空新侧"
fi
ok "空基线回滚清空新侧"
check_eq "legacy empty-case" "$(cat "$OLD_ROOT/index.html")" "空基线回滚不动旧侧"

echo "== 6. 无备份时回滚报错 =="
BACKUP_ROOT=$SANDBOX/no-backup/backups
mkdir -p "$BACKUP_ROOT"
if run_rollback >/dev/null 2>&1; then
  fail "没有备份时 rollback.sh 应返回非 0"
fi
ok "无备份时 rollback.sh 返回非 0"

echo "== 7. 文档命令形态 =="
DEPLOY_MD="$SCRIPT_DIR/../DEPLOY.md"
grep -q "ssh <host> 'sudo env DIST_DIR=" "$DEPLOY_MD" || fail "DEPLOY.md 缺少 ssh <host> 'sudo env DIST_DIR= 形式"
ok "DEPLOY.md 使用 sudo env DIST_DIR= 形式"
if grep -q "ssh <host> 'sudo DIST_DIR=" "$DEPLOY_MD"; then
  fail "DEPLOY.md 仍有 sudo DIST_DIR= 形式（默认 sudoers env_reset 会丢变量）"
fi
ok "DEPLOY.md 无 sudo DIST_DIR= 形式"

CSP_MD="$SCRIPT_DIR/../nginx/csp-report-only.md"
bare_urls=$(grep -o "https://<server-hostname>[^ )'\"]*" "$CSP_MD" | grep -v ":8443" || true)
[ -z "$bare_urls" ] || fail "csp-report-only.md 的 <server-hostname> URL 缺 :8443（实际只监听 80/8443）：$bare_urls"
ok "csp-report-only.md 的 <server-hostname> URL 都带 :8443（与 listen 一致）"
if grep -q "/var/www/html/deploy/nginx" "$CSP_MD"; then
  grep -q "git -C /var/www/html pull" "$CSP_MD" ||
    fail "csp-report-only.md 引用 gz checkout 的 deploy/nginx，却没有更新 checkout 的前置命令"
  ok "csp-report-only.md 的安装源带 checkout 前置条件"
fi
grep -q "先部署 /var/www/base，再切换 nginx 配置" "$CSP_MD" ||
  fail "csp-report-only.md 缺少「先部署 /var/www/base，再切换 nginx 配置」的顺序说明"
ok "csp-report-only.md 写明先部署新侧再切配置"

DEPLOY_SEC7=$(sed -n '/^## 7\./,$p' "$DEPLOY_MD")
printf '%s\n' "$DEPLOY_SEC7" | grep -q "先部署" ||
  fail "DEPLOY.md 第 7 节缺少部署顺序关键词「先部署」"
printf '%s\n' "$DEPLOY_SEC7" | grep -q "deploy.sh" ||
  fail "DEPLOY.md 第 7 节缺少 deploy.sh"
printf '%s\n' "$DEPLOY_SEC7" | grep -q "nginx" ||
  fail "DEPLOY.md 第 7 节缺少 nginx"
ok "DEPLOY.md 第 7 节写明部署顺序（先部署新侧，再切 nginx）"
if grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' "$DEPLOY_MD" | grep -vE '^(127\.0\.0\.1|0\.0\.0\.0)$' | grep -q .; then
  fail "DEPLOY.md 含具体 IP 地址（公开仓库应使用占位符）"
fi
ok "DEPLOY.md 无具体 IP 地址"
README_MD="$SCRIPT_DIR/../../README.md"
grep -q "<site-root>" "$README_MD" || fail "README.md 未使用 <site-root> 占位符"
grep -q "8443" "$README_MD" || fail "README.md 未写明 8443 端口说明"
if grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' "$README_MD" | grep -vE '^(127\.0\.0\.1)$' | grep -q .; then
  fail "README.md 含具体 IP 地址（公开仓库应使用占位符）"
fi
ok "README.md 使用占位符且无具体 IP"

echo "== 7b. 文档 lint：旧 443 模板不得再作为安装源 =="
if grep -q "nginx\.conf\.template" "$DEPLOY_MD"; then
  fail "DEPLOY.md 仍引用旧 443 模板 nginx.conf.template（应改指 deploy/nginx/intranet-nav.conf）"
fi
ok "DEPLOY.md 不再引用旧 443 模板"
grep -q "deploy/nginx/intranet-nav.conf" "$DEPLOY_MD" ||
  fail "DEPLOY.md 未指向现行站点配置源 deploy/nginx/intranet-nav.conf"
ok "DEPLOY.md 指向现行站点配置源"
NGINX_TPL="$SCRIPT_DIR/../nginx.conf.template"
head -n 10 "$NGINX_TPL" | grep -q "历史" || fail "nginx.conf.template 头部缺少「历史配置」标注"
head -n 10 "$NGINX_TPL" | grep -q "不得安装" || fail "nginx.conf.template 头部缺少「不得安装」警示"
ok "nginx.conf.template 头部标注历史配置、不得安装"

echo "== 8. 护栏：.. 不得绕过护栏写旧侧 =="
DOT=$SANDBOX/dotdot
mkdir -p "$DOT/legacy" "$DOT/backup" "$DOT/dist"
printf 'old\n' >"$DOT/legacy/old.txt"
printf 'new\n' >"$DOT/dist/index.html"
if env BASE_ROOT="$DOT/not-yet/../legacy" BACKUP_ROOT="$DOT/backup" LEGACY_ROOT="$DOT/legacy" \
  DIST_DIR="$DOT/dist" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  fail "BASE_ROOT 含 .. 且物理落入旧侧时应拒绝"
fi
ok "BASE_ROOT 含 .. 且物理落入旧侧时被拒绝"
check_eq "old" "$(cat "$DOT/legacy/old.txt")" "旧侧未被 .. 路径写入"
check_absent "$DOT/legacy/index.html" "旧侧没有出现部署产物"
if env BASE_ROOT="$DOT/safe/base/../base" BACKUP_ROOT="$DOT/backup2" LEGACY_ROOT="$DOT/legacy" \
  DIST_DIR="$DOT/dist" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  ok ".. 解析后不重叠时仍可部署"
else
  fail ".. 解析后不重叠时不应被拒绝"
fi
check_file "$DOT/safe/base/index.html" ".. 路径部署落到解析后的新侧"

echo "== 9. 护栏：DIST_DIR 符号链接指向新侧内部 =="
DL=$SANDBOX/distlink
mkdir -p "$DL/base/sub" "$DL/backup" "$DL/real-dist"
printf 'keep\n' >"$DL/base/keep.txt"
printf 'x\n' >"$DL/base/sub/x.txt"
printf 'new\n' >"$DL/real-dist/index.html"
ln -s "$DL/base/sub" "$DL/dlink"
if env BASE_ROOT="$DL/base" BACKUP_ROOT="$DL/backup" LEGACY_ROOT="$OLD_ROOT" \
  DIST_DIR="$DL/dlink" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  fail "DIST_DIR 符号链接指向 BASE_ROOT 内时应拒绝"
fi
ok "DIST_DIR 符号链接指向 BASE_ROOT 内时被拒绝"
check_file "$DL/base/keep.txt" "新侧未被 DIST_DIR 链接清空"

echo "== 10. rsync 失败自动回滚 =="
if [ "$(id -u)" -eq 0 ]; then
  echo "SKIP rsync 失败回滚（root 可读 chmod 000 文件，构造不出失败）"
else
  RS=$SANDBOX/rsyncfail
  mkdir -p "$RS/base" "$RS/backup" "$RS/dist"
  printf 'keep\n' >"$RS/base/keep.txt"
  printf 'new\n' >"$RS/dist/index.html"
  printf 'secret\n' >"$RS/dist/secret.txt"
  chmod 000 "$RS/dist/secret.txt"
  if env BASE_ROOT="$RS/base" BACKUP_ROOT="$RS/backup" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$RS/dist" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
    chmod 644 "$RS/dist/secret.txt"
    fail "rsync 失败时 deploy.sh 应返回非 0"
  fi
  chmod 644 "$RS/dist/secret.txt"
  ok "rsync 失败时 deploy.sh 返回非 0"
  check_eq "keep" "$(cat "$RS/base/keep.txt")" "rsync 失败后新侧恢复为部署前"
  check_absent "$RS/base/index.html" "rsync 失败不留下半套产物"
fi

echo "== 11. 并发 deploy 串行化 =="
CC=$SANDBOX/concurrent
mkdir -p "$CC/base" "$CC/backup" "$CC/distA" "$CC/distB" "$CC/bin"
i=0
while [ "$i" -lt 200 ]; do
  i=$((i + 1))
  printf 'A\n' >"$CC/distA/f$i.txt"
  printf 'B\n' >"$CC/distB/f$i.txt"
done
printf 'A\n' >"$CC/distA/index.html"
printf 'B\n' >"$CC/distB/index.html"
REAL_RSYNC=$(command -v rsync)
cat >"$CC/bin/rsync" <<MOCK
#!/usr/bin/env bash
sleep 0.3
exec "$REAL_RSYNC" "\$@"
MOCK
chmod +x "$CC/bin/rsync"
(
  env PATH="$CC/bin:$PATH" BASE_ROOT="$CC/base" BACKUP_ROOT="$CC/backup" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$CC/distA" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >"$CC/deployA.log" 2>&1
) &
pidA=$!
(
  env PATH="$CC/bin:$PATH" BASE_ROOT="$CC/base" BACKUP_ROOT="$CC/backup" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$CC/distB" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >"$CC/deployB.log" 2>&1
) &
pidB=$!
rcA=0
rcB=0
wait "$pidA" || rcA=$?
wait "$pidB" || rcB=$?
if [ "$rcA" -ne 0 ] || [ "$rcB" -ne 0 ]; then
  printf '并发 deploy 日志（rcA=%s rcB=%s）：\n' "$rcA" "$rcB" >&2
  for logf in "$CC/deployA.log" "$CC/deployB.log"; do
    printf '%s\n' "--- $logf ---" >&2
    cat "$logf" >&2 || true
  done
  printf '%s\n' "--- 锁目录状态 ---" >&2
  ls -la "$CC/backup" >&2 || true
fi
check_eq "0 0" "$rcA $rcB" "两个并发部署都成功（被串行化）"
idx=$(cat "$CC/base/index.html")
variants=$(cat "$CC"/base/f*.txt | sort -u | tr -d '\n')
check_eq "$idx" "$variants" "并发部署后新侧来自同一套产物（无混合）"
check_absent "$CC/backup/.deploy.lock" "部署结束后释放锁"

echo "== 11b. 两个等待者同时遇到失效锁 =="
SC=$SANDBOX/stale-concurrent
mkdir -p "$SC/base" "$SC/backup/.deploy.lock" "$SC/distA" "$SC/distB" "$SC/bin"
printf '999999\n' >"$SC/backup/.deploy.lock/pid"
if kill -0 999999 2>/dev/null; then
  fail "测试前提不成立：pid 999999 仍存在"
fi
i=0
while [ "$i" -lt 100 ]; do
  i=$((i + 1))
  printf 'A\n' >"$SC/distA/f$i.txt"
  printf 'B\n' >"$SC/distB/f$i.txt"
done
printf 'A\n' >"$SC/distA/index.html"
printf 'B\n' >"$SC/distB/index.html"
cat >"$SC/bin/rsync" <<MOCK
#!/usr/bin/env bash
sleep 0.2
exec "$REAL_RSYNC" "\$@"
MOCK
chmod +x "$SC/bin/rsync"
(
  env PATH="$SC/bin:$PATH" BASE_ROOT="$SC/base" BACKUP_ROOT="$SC/backup" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$SC/distA" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >"$SC/deployA.log" 2>&1
) &
scA=$!
(
  env PATH="$SC/bin:$PATH" BASE_ROOT="$SC/base" BACKUP_ROOT="$SC/backup" LEGACY_ROOT="$OLD_ROOT" \
    DIST_DIR="$SC/distB" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >"$SC/deployB.log" 2>&1
) &
scB=$!
sc_rcA=0
sc_rcB=0
wait "$scA" || sc_rcA=$?
wait "$scB" || sc_rcB=$?
if [ "$sc_rcA" -ne 0 ] || [ "$sc_rcB" -ne 0 ]; then
  printf '失效锁并发 deploy 日志（rcA=%s rcB=%s）：\n' "$sc_rcA" "$sc_rcB" >&2
  for logf in "$SC/deployA.log" "$SC/deployB.log"; do
    printf '%s\n' "--- $logf ---" >&2
    cat "$logf" >&2 || true
  done
  printf '%s\n' "--- 锁目录状态 ---" >&2
  ls -la "$SC/backup" >&2 || true
fi
check_eq "0 0" "$sc_rcA $sc_rcB" "两个等待者遇到失效锁后都成功"
sc_idx=$(cat "$SC/base/index.html")
sc_variants=$(cat "$SC"/base/f*.txt | sort -u | tr -d '\n')
check_eq "$sc_idx" "$sc_variants" "失效锁并发后新侧来自同一套产物"
check_absent "$SC/backup/.deploy.lock" "失效锁并发后锁已释放"
if compgen -G "$SC/backup/.deploy.lock.stale.*" >/dev/null; then
  fail "留下 stale 锁目录：$(ls -d "$SC"/backup/.deploy.lock.stale.* 2>/dev/null)"
fi
ok "无 stale 锁残留"

echo "== 12. rollback 在 nginx 失败时恢复回滚前状态 =="
RB=$SANDBOX/rbfail
mkdir -p "$RB/base" "$RB/backup/20261216-000000" "$RB/legacy"
printf 'live\n' >"$RB/base/index.html"
printf 'old\n' >"$RB/backup/20261216-000000/index.html"
printf 'TIMESTAMP=20261216-000000\nBASE_ROOT=%s\nEMPTY_BASE=0\n' "$RB/base" >"$RB/backup/20261216-000000.info"
ln -s 20261216-000000 "$RB/backup/latest"
touch "$FAIL_NGINX_TEST"
if env BASE_ROOT="$RB/base" BACKUP_ROOT="$RB/backup" LEGACY_ROOT="$RB/legacy" \
  NGINX_BIN="$NGINX_BIN" bash "$SCRIPT_DIR/rollback.sh" >/dev/null 2>&1; then
  rm -f "$FAIL_NGINX_TEST"
  fail "nginx 失败时 rollback.sh 应返回非 0"
fi
rm -f "$FAIL_NGINX_TEST"
ok "nginx 失败时 rollback.sh 返回非 0"
check_eq "live" "$(cat "$RB/base/index.html")" "rollback 失败后新侧恢复为回滚前状态"

echo "== 13. deploy.sh 用法注释 =="
grep -q "sudo env DIST_DIR=" "$SCRIPT_DIR/deploy.sh" || fail "deploy.sh 用法注释缺少 sudo env DIST_DIR="
ok "deploy.sh 用法注释使用 sudo env DIST_DIR="
if grep -q "sudo DIST_DIR=" "$SCRIPT_DIR/deploy.sh"; then
  fail "deploy.sh 仍有 sudo DIST_DIR= 形式"
fi
ok "deploy.sh 无 sudo DIST_DIR= 形式"

echo "== 14. /bin/bash 3.2：失效锁（pid 已死）被清理并继续部署 =="
BASH32=/bin/bash
# shellcheck disable=SC2016  # 故意用单引号：让 /bin/bash 3.2 子进程展开 BASH_VERSION 变量（父 shell 展开会拿到父版本，测试失效）
BASH32_VERSION=$("$BASH32" -c 'printf %s "$BASH_VERSION"' 2>/dev/null || true)
if [ "${BASH32_VERSION%%.*}" != "3" ]; then
  echo "SKIP 14/14b：$BASH32 是 bash ${BASH32_VERSION:-未知}，不是 3.x（CI 上属预期；多字节变量名问题只在 3.x 复现）"
else
SL=$SANDBOX/stalelock
mkdir -p "$SL/base" "$SL/backup/.deploy.lock" "$SL/dist" "$SL/legacy"
printf 'old\n' >"$SL/base/index.html"
printf 'new\n' >"$SL/dist/index.html"
printf '999999\n' >"$SL/backup/.deploy.lock/pid"
if kill -0 999999 2>/dev/null; then
  fail "测试前提不成立：pid 999999 仍存在"
fi
if env BASE_ROOT="$SL/base" BACKUP_ROOT="$SL/backup" LEGACY_ROOT="$SL/legacy" \
  DIST_DIR="$SL/dist" NGINX_BIN="skip" "$BASH32" "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1; then
  ok "/bin/bash 下失效锁被清理并继续部署"
else
  fail "/bin/bash 下失效锁应被清理并继续部署"
fi
check_eq "new" "$(cat "$SL/base/index.html")" "失效锁清理后部署成功"
check_absent "$SL/backup/.deploy.lock" "失效锁已删除"

echo "== 14b. /bin/bash 3.2：等待超时消息（持有者存活） =="
TO=$SANDBOX/timeoutlock
mkdir -p "$TO/base" "$TO/backup/.deploy.lock" "$TO/dist" "$TO/legacy" "$TO/bin"
printf 'old\n' >"$TO/base/index.html"
printf 'new\n' >"$TO/dist/index.html"
printf '%s\n' "$$" >"$TO/backup/.deploy.lock/pid"
printf '#!/usr/bin/env bash\nexit 0\n' >"$TO/bin/sleep"
chmod +x "$TO/bin/sleep"
to_rc=0
to_err=$(env PATH="$TO/bin:$PATH" BASE_ROOT="$TO/base" BACKUP_ROOT="$TO/backup" LEGACY_ROOT="$TO/legacy" \
  DIST_DIR="$TO/dist" NGINX_BIN="skip" "$BASH32" "$SCRIPT_DIR/deploy.sh" 2>&1) || to_rc=$?
[ "$to_rc" -ne 0 ] || fail "锁被存活进程占用时应等待超时失败"
ok "锁被存活进程占用时超时失败"
case "$to_err" in
*"等待部署锁超时"*) ok "超时消息正常输出（bash 3.2 下无 unbound variable）" ;;
*) fail "超时消息缺失或崩溃：$to_err" ;;
esac
check_file "$TO/backup/.deploy.lock/pid" "持有者存活时锁被保留"
fi

echo "== 15. 备份 rsync 失败：中止且不留下可被 rollback 选中的备份 =="
if [ "$(id -u)" -eq 0 ]; then
  echo "SKIP 备份 rsync 失败（root 可读 chmod 000 文件，构造不出失败）"
else
  BF=$SANDBOX/backupfail
  mkdir -p "$BF/base" "$BF/backup" "$BF/dist" "$BF/legacy"
  printf 'keep\n' >"$BF/base/keep.txt"
  printf 'secret\n' >"$BF/base/secret.txt"
  chmod 000 "$BF/base/secret.txt"
  printf 'new\n' >"$BF/dist/index.html"
  bf_rc=0
  env BASE_ROOT="$BF/base" BACKUP_ROOT="$BF/backup" LEGACY_ROOT="$BF/legacy" \
    DIST_DIR="$BF/dist" NGINX_BIN="skip" bash "$SCRIPT_DIR/deploy.sh" >/dev/null 2>&1 || bf_rc=$?
  chmod 644 "$BF/base/secret.txt"
  [ "$bf_rc" -ne 0 ] || fail "备份 rsync 失败时 deploy.sh 应返回非 0"
  ok "备份 rsync 失败时 deploy.sh 返回非 0"
  check_absent "$BF/backup/latest" "备份失败不更新 latest"
  check_eq "" "$(ls -A "$BF/backup" 2>/dev/null || true)" "备份失败不留下半截备份目录"
  if env BASE_ROOT="$BF/base" BACKUP_ROOT="$BF/backup" LEGACY_ROOT="$BF/legacy" \
    NGINX_BIN="skip" bash "$SCRIPT_DIR/rollback.sh" >/dev/null 2>&1; then
    fail "备份失败后无参 rollback 不应选中半截备份"
  fi
  ok "备份失败后无参 rollback 被拒绝"
  check_eq "keep" "$(cat "$BF/base/keep.txt")" "备份失败后新侧内容未被回滚改动"
  check_file "$BF/base/secret.txt" "备份失败后新侧 secret.txt 仍在"
fi

echo "== 16. rollback 拒绝缺 .info 的备份 =="
MI=$SANDBOX/missinginfo
mkdir -p "$MI/base" "$MI/backup/20261216-000000" "$MI/legacy"
printf 'live\n' >"$MI/base/index.html"
printf 'stale\n' >"$MI/backup/20261216-000000/index.html"
if env BASE_ROOT="$MI/base" BACKUP_ROOT="$MI/backup" LEGACY_ROOT="$MI/legacy" \
  NGINX_BIN="skip" bash "$SCRIPT_DIR/rollback.sh" >/dev/null 2>&1; then
  fail "无参 rollback 不应自动选中缺 .info 的备份"
fi
ok "无参 rollback 跳过缺 .info 的备份"
check_eq "live" "$(cat "$MI/base/index.html")" "缺 .info 的备份未被恢复进新侧"
mi_rc=0
mi_out=$(env BASE_ROOT="$MI/base" BACKUP_ROOT="$MI/backup" LEGACY_ROOT="$MI/legacy" \
  NGINX_BIN="skip" bash "$SCRIPT_DIR/rollback.sh" 20261216-000000 2>&1) || mi_rc=$?
[ "$mi_rc" -ne 0 ] || fail "显式指定缺 .info 的备份也应被拒绝"
ok "显式指定缺 .info 的备份被拒绝"
case "$mi_out" in
*"元数据"* | *"不完整"* | *".info"*) ok "拒绝时给出元数据缺失提示" ;;
*) fail "拒绝时应提示元数据缺失（实际：${mi_out}）" ;;
esac
check_eq "live" "$(cat "$MI/base/index.html")" "显式拒绝后新侧仍为回滚前内容"

echo "== 17. 无 latest：newest_backup 选中完整备份、拒绝不完整备份 =="
NL=$SANDBOX/nolatest
mkdir -p "$NL/base" "$NL/backup/20261216-000000" "$NL/legacy"
printf 'live\n' >"$NL/base/index.html"
printf 'old\n' >"$NL/backup/20261216-000000/index.html"
printf 'TIMESTAMP=20261216-000000\nBASE_ROOT=%s\nEMPTY_BASE=0\n' "$NL/base" >"$NL/backup/20261216-000000.info"
check_absent "$NL/backup/latest" "前提：备份根没有 latest 指针"
if env BASE_ROOT="$NL/base" BACKUP_ROOT="$NL/backup" LEGACY_ROOT="$NL/legacy" \
  NGINX_BIN="skip" bash "$SCRIPT_DIR/rollback.sh" >/dev/null 2>&1; then
  ok "无 latest 时无参 rollback 选中完整备份并成功"
else
  fail "无 latest 时无参 rollback 应选中完整备份（newest_backup 尾斜杠回归）"
fi
check_eq "old" "$(cat "$NL/base/index.html")" "无 latest 回滚恢复了备份内容"

# 仅有不完整备份（.info 齐全但 EMPTY_BASE=0 且目录为空）：仍须拒绝。
NL2=$SANDBOX/nolatest-incomplete
mkdir -p "$NL2/base" "$NL2/backup/20261216-000001" "$NL2/legacy"
printf 'live2\n' >"$NL2/base/index.html"
printf 'TIMESTAMP=20261216-000001\nBASE_ROOT=%s\nEMPTY_BASE=0\n' "$NL2/base" >"$NL2/backup/20261216-000001.info"
if env BASE_ROOT="$NL2/base" BACKUP_ROOT="$NL2/backup" LEGACY_ROOT="$NL2/legacy" \
  NGINX_BIN="skip" bash "$SCRIPT_DIR/rollback.sh" >/dev/null 2>&1; then
  fail "无 latest 且仅有不完整备份时 rollback 应拒绝"
fi
ok "无 latest 且仅有不完整备份时 rollback 被拒绝"
check_eq "live2" "$(cat "$NL2/base/index.html")" "不完整备份未被恢复进新侧"

echo "== 18. data 接口：只放行白名单文件，其余全拒 =="
NGINX_CONF="$SCRIPT_DIR/../nginx/intranet-nav.conf"
check_file "$NGINX_CONF" "站点配置源存在"

# 白名单写法：location = <uri> { alias <文件>; }
extract_exact_line() { # uri
  grep -F "location = $1 { alias " "$NGINX_CONF" | head -1
}

expect_exact_allowed() { # location 基路径 文件...
  local loc="$1" base="$2" f line
  shift 2
  for f in "$@"; do
    line=$(extract_exact_line "$loc$f")
    if [ -n "$line" ] && printf '%s\n' "$line" | grep -Fq "alias $base$f;"; then
      ok "$loc$f 精确放行（alias ${base}${f}）"
    else
      fail "$loc$f 未精确放行到 ${base}${f}（实际：${line:-无}）"
    fi
  done
}

expect_not_allowed() { # location 文件...
  local loc="$1" f
  shift
  for f in "$@"; do
    if grep -Fq "location = $loc$f " "$NGINX_CONF"; then
      fail "$loc$f 不应在白名单里"
    else
      ok "$loc$f 不在白名单（由 deny 兜底）"
    fi
  done
}

expect_deny_block() { # location
  if grep -Fq "location $1 { deny all; }" "$NGINX_CONF"; then
    ok "$1 有 deny all 兜底"
  else
    fail "$1 缺少 deny all 兜底"
  fi
}

expect_exact_allowed /software-tracker/data/ "/home/<user>/software-tracker/" status.json history.json
expect_exact_allowed /concert-tracker/data/ "/home/<user>/concert-tracker/" status.json history.json artists.json
expect_exact_allowed /go-quota/data/ "/home/<user>/go-quota/" status.json history.json usage.json
expect_exact_allowed /ai-radar/data/ "/home/<user>/ai-radar/export/" data.json

expect_not_allowed /software-tracker/data/ judge.py check.sh cron.log config.json notes.md site.conf
expect_not_allowed /concert-tracker/data/ backup.sh backup.log commit.py README.md app.conf 监控执行日志
expect_not_allowed /go-quota/data/ __pycache__/collect.cpython-314.pyc collect.py deploy.sh cron.log key config.json
expect_not_allowed /ai-radar/data/ config.json README.md app.conf collect.py run.sh cron.log key cache.pyc

expect_deny_block /software-tracker/data/
expect_deny_block /concert-tracker/data/
expect_deny_block /go-quota/data/
expect_deny_block /ai-radar/data/

if grep -n 'allow all;' "$NGINX_CONF"; then
  fail "data 接口仍有 allow all"
else
  ok "data 接口无 allow all（全部走白名单）"
fi

# CSP 指令齐全：每个 map 取值都必须带 base-uri / frame-ancestors / object-src。
csp_incomplete=$(grep -E 'default-src' "$NGINX_CONF" | grep -vcE "base-uri 'self'.*frame-ancestors 'none'.*object-src 'none'" || true)
if [ "$csp_incomplete" -eq 0 ]; then
  ok "所有 CSP 取值都含 base-uri / frame-ancestors / object-src"
else
  fail "${csp_incomplete} 条 CSP 取值缺 base-uri / frame-ancestors / object-src"
fi

echo "== 19. 静态：\$var 紧跟非 ASCII 字符（bash 3.2 变量名边界） =="
if grep -nE '\$[A-Za-z_][A-Za-z0-9_]*[^ -~]' "$SCRIPT_DIR"/*.sh; then
  fail "deploy 脚本里存在 \$var 紧跟非 ASCII 字符；bash 3.2 会把首字节并入变量名"
else
  ok "deploy 脚本无 \$var 紧跟非 ASCII 字符"
fi

echo "== 20. 公开卫生：仓库内无私有地址 =="
# 自匹配防护：检查自身模式时用字符类（如 `\.ts[.]net`），不要让正则命中脚本自己。
REPO_ROOT="$SCRIPT_DIR/../.."
PRIVATE_IP_RE='^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.)'
if ( cd "$REPO_ROOT" && git grep -h -o -E '([0-9]{1,3}\.){3}[0-9]{1,3}' -- ':!package-lock.json' ':!dist' ) 2>/dev/null \
  | grep -vE '^(127\.0\.0\.1|0\.0\.0\.0|8\.8\.8\.8|1\.1\.1\.1|100\.64\.0\.0)$' \
  | grep -qE "$PRIVATE_IP_RE"; then
  fail "仓库含私有网段 IP（公开仓库只允许占位符）"
else
  ok "无私有网段 IP"
fi
if ( cd "$REPO_ROOT" && git grep -q -E '\.ts[.]net|[.]icu\b' -- ':!package-lock.json' ':!dist' ) 2>/dev/null; then
  fail "仓库含私有主机名/域名后缀"
else
  ok "无私有主机名或域名后缀"
fi
# 占位符（<user>、<host>）允许；真实用户主目录路径不允许。
if ( cd "$REPO_ROOT" && git grep -h -o -E '/(Users|home)/[^<[:space:]/][^/[:space:]]*' -- ':!package-lock.json' ':!dist' ) 2>/dev/null | grep -q .; then
  fail "仓库含真实用户主目录路径（占位符请写 <user>）"
else
  ok "无真实用户主目录路径"
fi

echo
echo "全部通过：$pass 项断言（沙箱：${SANDBOX}）"
