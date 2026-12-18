#!/usr/bin/env bash
# _common.sh - deploy.sh / rollback.sh 共用的路径护栏、权限归一、nginx 校验与备份恢复。
# 不单独执行；由同目录脚本 source。
#
# 调用方需先定义：BASE_ROOT、BACKUP_ROOT、LEGACY_ROOT、NGINX_BIN。
# 设计约束：所有写操作只允许落在 BASE_ROOT（新侧）与 BACKUP_ROOT（备份），
# LEGACY_ROOT（旧侧 /var/www/html）只参与路径比较，脚本从不写入它。

log() { printf '[%s] %s\n' "${LOG_TAG:-intranet-nav}" "$*"; }
die() {
  printf '[%s] 错误：%s\n' "${LOG_TAG:-intranet-nav}" "$*" >&2
  exit 1
}

strip_trailing_slash() {
  local p=$1
  while [ "$p" != "/" ] && [ "${p%/}" != "$p" ]; do
    p=${p%/}
  done
  printf '%s' "$p"
}

# same_or_inside 路径 父路径：路径等于父路径或位于其下时为真。
same_or_inside() {
  if [ "$1" = "$2" ]; then
    return 0
  fi
  case "$1" in
  "$2"/*) return 0 ;;
  esac
  return 1
}

dir_has_entries() {
  local d=$1 entry
  [ -d "$d" ] || return 1
  for entry in "$d"/* "$d"/.[!.]* "$d"/..?*; do
    if [ -e "$entry" ] || [ -L "$entry" ]; then
      return 0
    fi
  done
  return 1
}

dir_is_empty() { ! dir_has_entries "$1"; }

# canonical_path：解析为用于护栏比较的真实路径（不要求路径已存在）。
# 按 POSIX 语义逐段解析：符号链接先展开，再处理 ..，所以 `link/..` 与字面父目录一致；
# 不存在的尾段按字面归一（只做 . / .. / 重复斜杠折叠）。
canonical_path() {
  local p=$1 resolved='' rest comp candidate target hops=0
  case "$p" in
  /*) rest=${p#/} ;;
  *)
    rest=$PWD/$p
    rest=${rest#/}
    ;;
  esac
  while [ -n "$rest" ]; do
    comp=${rest%%/*}
    if [ "$comp" = "$rest" ]; then
      rest=
    else
      rest=${rest#*/}
    fi
    case "$comp" in
    '' | .) continue ;;
    ..)
      resolved=${resolved%/*}
      continue
      ;;
    esac
    candidate=$resolved/$comp
    if [ -L "$candidate" ]; then
      hops=$((hops + 1))
      if [ "$hops" -gt 40 ]; then
        # 符号链接环：保守地保留字面路径
        resolved=$candidate
        continue
      fi
      target=$(readlink "$candidate")
      case "$target" in
      /*)
        resolved=
        rest=${target#/}${rest:+/$rest}
        ;;
      *) rest=$target${rest:+/$rest} ;;
      esac
    else
      resolved=$candidate
    fi
  done
  printf '%s' "${resolved:-/}"
}

# 护栏：新侧与旧侧不得互相包含；备份不得与新侧或旧侧重叠；新侧不得是符号链接。
validate_paths() {
  local base=$1 backup=$2 legacy=$3
  local cbase cbackup clegacy

  [ -n "$base" ] || die "BASE_ROOT 不能为空"
  [ -n "$backup" ] || die "BACKUP_ROOT 不能为空"
  [ -n "$legacy" ] || die "LEGACY_ROOT 不能为空"

  case "$base" in /*) ;; *) die "BASE_ROOT 必须是绝对路径：$base" ;; esac
  case "$backup" in /*) ;; *) die "BACKUP_ROOT 必须是绝对路径：$backup" ;; esac
  case "$legacy" in /*) ;; *) die "LEGACY_ROOT 必须是绝对路径：$legacy" ;; esac

  [ "$base" != "/" ] || die "BASE_ROOT 不能是 /"
  [ "$backup" != "/" ] || die "BACKUP_ROOT 不能是 /"
  if [ -L "$base" ]; then
    die "BASE_ROOT 不能是符号链接：${base}（防止顺着链接写到旧侧）"
  fi
  if [ -L "$backup" ]; then
    die "BACKUP_ROOT 不能是符号链接：$backup"
  fi
  if [ -e "$base" ] && [ ! -d "$base" ]; then
    die "BASE_ROOT 已存在但不是目录：$base"
  fi

  # 用解析后的真实路径比较，防止通过父目录符号链接绕过护栏。
  cbase=$(canonical_path "$base")
  cbackup=$(canonical_path "$backup")
  clegacy=$(canonical_path "$legacy")

  if same_or_inside "$cbase" "$clegacy" || same_or_inside "$clegacy" "$cbase"; then
    die "BASE_ROOT 与旧侧 LEGACY_ROOT 重叠：BASE_ROOT=$base($cbase) LEGACY_ROOT=$legacy($clegacy)（部署只允许写新侧）"
  fi
  if same_or_inside "$cbackup" "$cbase" || same_or_inside "$cbase" "$cbackup"; then
    die "BACKUP_ROOT 与 BASE_ROOT 不能互相包含：BASE_ROOT=$base($cbase) BACKUP_ROOT=$backup($cbackup)"
  fi
  if same_or_inside "$cbackup" "$clegacy" || same_or_inside "$clegacy" "$cbackup"; then
    die "BACKUP_ROOT 与旧侧 LEGACY_ROOT 不能互相包含：BACKUP_ROOT=$backup($cbackup) LEGACY_ROOT=$legacy($clegacy)"
  fi
}

# 非 root 只允许在完整覆盖生产默认路径时运行（即沙箱模式）。
# 用 canonical 路径与默认值比较，`/var/www/./base` 之类的写法不能冒充「已覆盖」。
require_root_or_sandbox() {
  local default_base=$1 default_backup=$2
  if [ "$(id -u)" -eq 0 ]; then
    return 0
  fi
  if [ "$(canonical_path "$BASE_ROOT")" = "$(canonical_path "$default_base")" ] ||
    [ "$(canonical_path "$BACKUP_ROOT")" = "$(canonical_path "$default_backup")" ]; then
    die "写 $default_base 或 $default_backup 需要 root：请用 sudo 运行；沙箱测试请同时用环境变量覆盖 BASE_ROOT 与 BACKUP_ROOT"
  fi
  log "非 root 且已覆盖 BASE_ROOT/BACKUP_ROOT：按沙箱模式继续（跳过 chown）"
}

# 新侧权限对齐旧侧：root:root 755（目录）/ 644（文件），www-data 经 other 位只读。
normalize_permissions() {
  [ -d "$BASE_ROOT" ] || die "BASE_ROOT 不存在，无法设置权限：$BASE_ROOT"
  chmod -R u=rwX,go=rX "$BASE_ROOT"
  chmod 755 "$BASE_ROOT"
  if [ "$(id -u)" -eq 0 ]; then
    chown -R root:root "$BASE_ROOT"
    log "权限已归一：${BASE_ROOT}（root:root 755，文件 644；www-data 只读）"
  else
    log "沙箱模式：跳过 chown，仅设置 $BASE_ROOT 为目录 755 / 文件 644"
  fi
}

# nginx -t 通过后才 reload；NGINX_BIN=skip 仅供沙箱跳过。
nginx_check_and_reload() {
  if [ "${NGINX_BIN:-}" = "skip" ]; then
    log "NGINX_BIN=skip：跳过 nginx -t 与 reload（仅限沙箱）"
    return 0
  fi
  [ -n "${NGINX_BIN:-}" ] || die "NGINX_BIN 为空；沙箱可用 NGINX_BIN=skip"
  command -v "$NGINX_BIN" >/dev/null 2>&1 || die "找不到 NGINX_BIN：$NGINX_BIN"

  log "校验 nginx 配置：$NGINX_BIN -t"
  if ! "$NGINX_BIN" -t; then
    return 1
  fi
  log "重载 nginx：$NGINX_BIN -s reload"
  "$NGINX_BIN" -s reload
}

# 维护 BACKUP_ROOT/latest 指针（BSD/GNU ln 行为一致的做法）。
set_latest_backup() {
  local target=$1
  if [ -L "$BACKUP_ROOT/latest" ] || [ -e "$BACKUP_ROOT/latest" ]; then
    rm -f "$BACKUP_ROOT/latest"
  fi
  if [ -n "$target" ]; then
    ln -s "$target" "$BACKUP_ROOT/latest"
  fi
}

# 把备份内容（或「空基线」）切回 BASE_ROOT；元数据里的 EMPTY_BASE=1 表示部署前新侧为空。
restore_payload() {
  local backup_dir=$1 info=${2:-} empty=0

  [ -d "$backup_dir" ] || die "备份目录不存在：$backup_dir"
  if [ -n "$info" ] && [ -f "$info" ]; then
    empty=$(awk -F= '/^EMPTY_BASE=/{print $2; exit}' "$info")
  elif dir_is_empty "$backup_dir"; then
    empty=1
  fi
  case "$empty" in
  0 | 1) ;;
  *) empty=0 ;;
  esac

  mkdir -p "$BASE_ROOT"
  if [ "$empty" -eq 1 ]; then
    local empty_dir
    log "备份记录为「部署前新侧为空」：清空 $BASE_ROOT"
    empty_dir=$(mktemp -d "${TMPDIR:-/tmp}/intranet-nav-empty.XXXXXX")
    rsync -a --checksum --delete "$empty_dir"/ "$BASE_ROOT"/
    rmdir "$empty_dir"
  else
    log "从备份恢复：$backup_dir → $BASE_ROOT"
    rsync -a --checksum --delete "$backup_dir"/ "$BASE_ROOT"/
  fi
}

# 并发锁：用 mkdir 的原子性实现（macOS 无 flock）。锁目录记录持有者 pid，
# 持有者已不在时清理失效锁；由 EXIT trap 释放。
LOCK_DIR=
LOCK_HELD=0

acquire_lock() {
  local lock_dir=$1 pid='' waited=0 stale='' got='' tmp
  mkdir -p "${lock_dir%/*}"
  # 单一循环同时覆盖「等待占用锁」与「pid 落地失败后重新排队」两条重试路径；
  # 两者共用 waited 超时计数，既保证失败后真正从抢锁重新开始，又避免无限忙等。
  while :; do
    if mkdir "$lock_dir" 2>/dev/null; then
      # pid 与锁原子落地：先写临时文件再 mv，消除「锁目录已建、pid 仍为空」窗口。
      # 若期间锁被移走/抢占导致写入或校验失败，撤回自己的空锁并重新排队，
      # 不带着半状态继续部署（并发首跑偶发非 0 退出的竞态窗口）。
      pid=''
      tmp="$lock_dir/pid.$$.tmp"
      if printf '%s\n' "$$" >"$tmp" 2>/dev/null &&
         mv "$tmp" "$lock_dir/pid" 2>/dev/null &&
         [ "$(cat "$lock_dir/pid" 2>/dev/null || true)" = "$$" ]; then
        break
      fi
      rm -f "$tmp" 2>/dev/null || true
      rmdir "$lock_dir" 2>/dev/null || true
    else
      pid=$(cat "$lock_dir/pid" 2>/dev/null || true)
      if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
        # 失效锁：用 mv 原子抢占，只有抢到的人能清理；抢到后再核对 pid，
        # 防止把「刚好在这期间新建的锁」当失效锁删掉。
        stale="${lock_dir}.stale.$$"
        if mv "$lock_dir" "$stale" 2>/dev/null; then
          got=$(cat "$stale/pid" 2>/dev/null || true)
          if [ "$got" = "$pid" ]; then
            log "清理失效锁：${lock_dir}（持有者 pid $pid 已不在）"
            rm -rf "$stale"
            continue
          fi
          if [ ! -e "$lock_dir" ] && [ ! -L "$lock_dir" ]; then
            mv "$stale" "$lock_dir" 2>/dev/null || log "警告：无法放回锁 ${stale}，请人工清理"
          else
            log "警告：失效锁抢占撞上新锁，保留 ${stale} 待人工清理"
          fi
        fi
      fi
    fi
    waited=$((waited + 1))
    if [ "$waited" -ge 300 ]; then
      die "等待部署锁超时：${lock_dir}（持有者 pid ${pid:-未知}）"
    fi
    sleep 0.2 2>/dev/null || sleep 1
  done
  LOCK_DIR=$lock_dir
  LOCK_HELD=1
  trap 'release_lock' EXIT
}

release_lock() {
  if [ "$LOCK_HELD" = 1 ] && [ -n "$LOCK_DIR" ]; then
    # 只在锁仍属于自己时释放：若期间被失效锁逻辑移动/重建，绝不删别人的锁。
    if [ "$(cat "$LOCK_DIR/pid" 2>/dev/null || true)" = "$$" ]; then
      rm -rf "$LOCK_DIR"
    fi
    LOCK_HELD=0
  fi
}
