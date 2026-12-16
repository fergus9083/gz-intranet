#!/usr/bin/env bash
# rollback.sh - 把「新侧」备份切回 /var/www/base，不触碰旧侧 /var/www/html。
#
# 默认使用 BACKUP_ROOT/latest；也可指定备份目录名或绝对路径。
# 静态站点体积小，rsync 恢复通常数秒完成，满足 ≤5 分钟要求（脚本会打印耗时并在超时告警）。
#
# 用法：
#   sudo deploy/scripts/rollback.sh                 # 回滚到最近一次备份
#   sudo deploy/scripts/rollback.sh 20261216-101500 # 回滚到指定备份
#   sudo deploy/scripts/rollback.sh /var/backups/gz-intranet-base/20261216-101500
#
# 环境变量：BASE_ROOT / BACKUP_ROOT / LEGACY_ROOT / NGINX_BIN，含义同 deploy.sh。
#
# 退出码：0 成功；1 参数 / 护栏 / 恢复失败。
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=deploy/scripts/_common.sh
. "$SCRIPT_DIR/_common.sh"

LOG_TAG=rollback

DEFAULT_BASE_ROOT=/var/www/base
DEFAULT_BACKUP_ROOT=/var/backups/gz-intranet-base
DEFAULT_LEGACY_ROOT=/var/www/html

BASE_ROOT=$(strip_trailing_slash "${BASE_ROOT:-$DEFAULT_BASE_ROOT}")
BACKUP_ROOT=$(strip_trailing_slash "${BACKUP_ROOT:-$DEFAULT_BACKUP_ROOT}")
LEGACY_ROOT=$(strip_trailing_slash "${LEGACY_ROOT:-$DEFAULT_LEGACY_ROOT}")
NGINX_BIN=${NGINX_BIN:-nginx}

newest_backup() {
  local d name newest=
  for d in "$BACKUP_ROOT"/*/; do
    [ -d "$d" ] || continue
    name=${d%/}
    name=${name##*/}
    case "$name" in
    20*) ;;
    *) continue ;;
    esac
    if [ -z "$newest" ] || [[ "$name" > "$newest" ]]; then
      newest=$name
    fi
  done
  printf '%s' "$newest"
}

resolve_backup() {
  local arg=${1:-} target=
  if [ -n "$arg" ]; then
    case "$arg" in
    /*) target=$arg ;;
    *) target="$BACKUP_ROOT/$arg" ;;
    esac
  elif [ -L "$BACKUP_ROOT/latest" ] || [ -e "$BACKUP_ROOT/latest" ]; then
    target=$(readlink "$BACKUP_ROOT/latest")
    case "$target" in
    /*) ;;
    *) target="$BACKUP_ROOT/$target" ;;
    esac
  else
    target=$(newest_backup)
    [ -n "$target" ] || die "没有可用备份：$BACKUP_ROOT"
    target="$BACKUP_ROOT/$target"
  fi
  printf '%s' "$(strip_trailing_slash "$target")"
}

main() {
  validate_paths "$BASE_ROOT" "$BACKUP_ROOT" "$LEGACY_ROOT"
  require_root_or_sandbox "$DEFAULT_BASE_ROOT" "$DEFAULT_BACKUP_ROOT"

  local backup_dir info start elapsed cbackup_dir cbackup_root
  backup_dir=$(resolve_backup "${1:-}")
  cbackup_dir=$(canonical_path "$backup_dir")
  cbackup_root=$(canonical_path "$BACKUP_ROOT")
  same_or_inside "$cbackup_dir" "$cbackup_root" ||
    die "备份目录必须位于 BACKUP_ROOT 之内：$backup_dir（BACKUP_ROOT=$BACKUP_ROOT）"
  if [ "$cbackup_dir" = "$cbackup_root" ]; then
    die "回滚目标不能是备份根本身：$backup_dir（会连带 latest 与所有历史备份）"
  fi
  [ -d "$backup_dir" ] || die "备份目录不存在：$backup_dir"
  info="$backup_dir.info"

  log "回滚目标：$backup_dir"
  start=$(date +%s)

  restore_payload "$backup_dir" "$info"
  normalize_permissions
  nginx_check_and_reload

  elapsed=$(($(date +%s) - start))
  log "回滚完成，用时 ${elapsed}s（要求 ≤300s）"
  if [ "$elapsed" -gt 300 ]; then
    log "警告：回滚超过 5 分钟，请检查站点体积与磁盘 / 网络"
  fi
  log "旧侧未改动：$LEGACY_ROOT"
}

main "$@"
