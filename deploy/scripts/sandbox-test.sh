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
SANDBOX=$(mktemp -d "${TMPDIR:-/tmp}/gz-base-sandbox.XXXXXX")
cleanup() { rm -rf "$SANDBOX"; }
trap cleanup EXIT

OLD_ROOT=$SANDBOX/var/www/html
BASE_ROOT=$SANDBOX/var/www/base
BACKUP_ROOT=$SANDBOX/var/backups/gz-intranet-base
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
grep -q "ssh gz 'sudo env DIST_DIR=" "$DEPLOY_MD" || fail "DEPLOY.md 缺少 ssh gz 'sudo env DIST_DIR= 形式"
ok "DEPLOY.md 使用 sudo env DIST_DIR= 形式"
if grep -q "ssh gz 'sudo DIST_DIR=" "$DEPLOY_MD"; then
  fail "DEPLOY.md 仍有 sudo DIST_DIR= 形式（默认 sudoers env_reset 会丢变量）"
fi
ok "DEPLOY.md 无 sudo DIST_DIR= 形式"

echo
echo "全部通过：$pass 项断言（沙箱：${SANDBOX}）"
