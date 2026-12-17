#!/usr/bin/env bash
# deploy.sh - 基座入口页「新侧」部署：只写 /var/www/base，绝不写旧侧 /var/www/html。
#
# 流程：路径护栏 → 备份当前新侧 → rsync dist/ 到新侧 → nginx -t → reload
#       nginx -t / reload 失败时自动把本次备份切回新侧。
#
# 用法：
#   sudo deploy/scripts/deploy.sh
#   sudo env DIST_DIR=/home/<user>/intranet-nav-dist deploy/scripts/deploy.sh
#   （必须用 sudo env：默认 sudoers 的 env_reset 会丢掉 sudo 后面的环境变量）
#
# 环境变量（默认值即 gz 生产目标）：
#   DIST_DIR     构建产物目录                         默认 <仓库根>/dist
#   BASE_ROOT    新侧站点根                           默认 /var/www/base
#   BACKUP_ROOT  新侧备份目录                         默认 /var/backups/intranet-nav-base
#   LEGACY_ROOT  旧侧站点根（仅用于护栏比较，从不写入） 默认 /var/www/html
#   NGINX_BIN    nginx 可执行文件；设为 skip 跳过校验与重载（仅限沙箱）
#
# 退出码：0 成功；1 参数 / 护栏 / 部署失败（nginx 失败会自动回滚本次部署）。
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
# shellcheck source=deploy/scripts/_common.sh
. "$SCRIPT_DIR/_common.sh"

LOG_TAG=deploy

DEFAULT_BASE_ROOT=/var/www/base
DEFAULT_BACKUP_ROOT=/var/backups/intranet-nav-base
DEFAULT_LEGACY_ROOT=/var/www/html

DIST_DIR=$(strip_trailing_slash "${DIST_DIR:-$REPO_ROOT/dist}")
BASE_ROOT=$(strip_trailing_slash "${BASE_ROOT:-$DEFAULT_BASE_ROOT}")
BACKUP_ROOT=$(strip_trailing_slash "${BACKUP_ROOT:-$DEFAULT_BACKUP_ROOT}")
LEGACY_ROOT=$(strip_trailing_slash "${LEGACY_ROOT:-$DEFAULT_LEGACY_ROOT}")
NGINX_BIN=${NGINX_BIN:-nginx}

main() {
  validate_paths "$BASE_ROOT" "$BACKUP_ROOT" "$LEGACY_ROOT"
  require_root_or_sandbox "$DEFAULT_BASE_ROOT" "$DEFAULT_BACKUP_ROOT"

  # 包含检查用 canonical 路径：DIST_DIR 是指向 BASE_ROOT 内部的符号链接时也必须拒绝。
  local cdist cbase
  cdist=$(canonical_path "$DIST_DIR")
  cbase=$(canonical_path "$BASE_ROOT")
  if same_or_inside "$cdist" "$cbase" || same_or_inside "$cbase" "$cdist"; then
    die "DIST_DIR 与 BASE_ROOT 不能互相包含：DIST_DIR=$DIST_DIR($cdist) BASE_ROOT=$BASE_ROOT($cbase)"
  fi
  [ -d "$DIST_DIR" ] || die "DIST_DIR 不存在：${DIST_DIR}（先在开发机 npm run build 并传输产物）"
  if dir_is_empty "$DIST_DIR"; then
    die "DIST_DIR 为空：$DIST_DIR"
  fi
  if [ ! -f "$DIST_DIR/index.html" ]; then
    log "提醒：DIST_DIR 下没有 index.html，确认这是入口页构建产物：$DIST_DIR"
  fi

  # 0) 并发锁：同一 BACKUP_ROOT 上的 deploy / rollback 串行执行
  acquire_lock "$BACKUP_ROOT/.deploy.lock"

  # 1) 备份当前新侧（含元数据；latest 指向最近一次成功发起的备份）
  local ts backup_dir info prev_latest=
  ts=$(date +%Y%m%d-%H%M%S)
  backup_dir="$BACKUP_ROOT/$ts"
  info="$backup_dir.info"
  # 同一秒内重复部署时避免覆盖已有备份
  if [ -e "$backup_dir" ] || [ -e "$info" ]; then
    ts="$ts-$$"
    backup_dir="$BACKUP_ROOT/$ts"
    info="$backup_dir.info"
  fi
  if [ -L "$BACKUP_ROOT/latest" ]; then
    prev_latest=$(readlink "$BACKUP_ROOT/latest")
  fi

  mkdir -p "$backup_dir"
  chmod 700 "$BACKUP_ROOT" "$backup_dir"
  local empty_base=1
  if dir_has_entries "$BASE_ROOT"; then
    empty_base=0
    log "备份当前新侧：$BASE_ROOT → $backup_dir"
    if ! rsync -a --checksum "$BASE_ROOT"/ "$backup_dir"/; then
      # 失败时立刻删掉半截备份：它没有 .info，但也不能留在 BACKUP_ROOT 里。
      rm -rf "$backup_dir"
      die "备份当前新侧失败（rsync 非 0）：已删除半截备份 ${backup_dir}，latest 未更新，新侧未改动"
    fi
  else
    log "当前新侧为空或不存在，记录空基线备份：$backup_dir"
  fi
  {
    printf 'TIMESTAMP=%s\n' "$ts"
    printf 'DIST_DIR=%s\n' "$DIST_DIR"
    printf 'BASE_ROOT=%s\n' "$BASE_ROOT"
    printf 'EMPTY_BASE=%s\n' "$empty_base"
  } >"$info"
  chmod 600 "$info"
  set_latest_backup "$ts"

  # 2) 只同步到新侧；--delete 的作用域被严格限制在 BASE_ROOT
  # --checksum：避免同尺寸且同秒的文件被 rsync 的 size+mtime 快速检查误判为未变
  log "同步产物：$DIST_DIR → $BASE_ROOT"
  mkdir -p "$BASE_ROOT"
  if ! rsync -a --checksum --delete "$DIST_DIR"/ "$BASE_ROOT"/; then
    log "同步产物失败：自动回滚到 $backup_dir"
    restore_payload "$backup_dir" "$info"
    normalize_permissions
    set_latest_backup "$prev_latest"
    die "部署失败（rsync 失败，新侧已回滚）"
  fi
  normalize_permissions

  # 3) nginx -t 通过后 reload；失败则自动回滚到本次备份
  if ! nginx_check_and_reload; then
    log "nginx 校验或重载失败：自动回滚到 $backup_dir"
    restore_payload "$backup_dir" "$info"
    normalize_permissions
    set_latest_backup "$prev_latest"
    if nginx_check_and_reload; then
      log "已回滚，nginx 恢复正常"
    else
      log "警告：回滚后 nginx 仍失败，请人工检查配置"
    fi
    die "部署失败（新侧已回滚）"
  fi

  log "部署完成：新侧=$BASE_ROOT 备份=$backup_dir"
  log "回滚命令：sudo $SCRIPT_DIR/rollback.sh"
}

main "$@"
