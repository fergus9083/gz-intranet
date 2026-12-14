#!/usr/bin/env bash
# 演唱会行程跟踪 · 数据备份脚本
#
# 用途：把 gz 上的关注清单与事件数据打包备份到本地磁盘，并按份数轮转旧备份。
# 输入：$BASE 目录下的 artists.json、status.json、history.json。
# 输出：$DEST/concert-tracker-<时间戳>.tar.gz 及同名 .sha256 校验文件；只保留最近 $KEEP 份 tar 包及对应 .sha256。
# 调用方式：bash backup.sh
#   路径可用环境变量覆盖，例如：BASE=/home/ubuntu/concert-tracker DEST=/home/ubuntu/upgrade-backup KEEP=7 bash backup.sh
#   cron 示例：15 3 * * * /bin/bash /home/ubuntu/concert-tracker/backup.sh >> /home/ubuntu/concert-tracker/backup.log 2>&1
#
# 本脚本只读写本地磁盘，不做任何网络传输。

set -euo pipefail

BASE="${BASE:-/home/ubuntu/concert-tracker}"
DEST="${DEST:-/home/ubuntu/upgrade-backup}"
KEEP="${KEEP:-7}"

mkdir -p "$DEST"

ts="$(date +%Y%m%d-%H%M%S)"
archive="$DEST/concert-tracker-$ts.tar.gz"

tar -czf "$archive" -C "$BASE" artists.json status.json history.json

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$archive" > "$archive.sha256"
else
  shasum -a 256 "$archive" > "$archive.sha256"
fi

# 轮转：文件名按时间戳升序排列，删除最旧的 (total - KEEP) 份 tar 包及对应 .sha256。
shopt -s nullglob
archives=("$DEST"/concert-tracker-*.tar.gz)
shopt -u nullglob

total=${#archives[@]}
if (( total > KEEP )); then
  for ((i = 0; i < total - KEEP; i++)); do
    rm -f -- "${archives[i]}" "${archives[i]}.sha256"
  done
fi
