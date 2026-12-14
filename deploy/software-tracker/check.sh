#!/usr/bin/env bash
#
# 软件追踪系统 · cron 入口（S4）— check.sh
#
# 可被 cron 直接调用，流程严格为：判定 → 原子写入 → 推送 → 自停。
#   TZ 由 crontab 的 CRON_TZ=Asia/Shanghai 保证；本脚本只用相对自身目录的定位，
#   数据与凭证分离：判定/写文件由 judge.py 完成，Bark 凭证仅由 notify.sh 从 gz 600 文件读取。
#
# cron 示例（见 deploy/DEPLOY.md / ai_fallback.md）：
#   CRON_TZ=Asia/Shanghai
#   0 9 */3 * * /bin/bash /home/ubuntu/software-tracker/check.sh >> /home/ubuntu/software-tracker/cron.log 2>&1
# （check.sh 与 judge.py 需同目录部署；本脚本不读取、不回显任何 token。）
#
# 演练（不污染真实数据）：
#   ST_TRACKER_DATA_DIR=/tmp/st-drill ST_TRACKER_SOURCES=/tmp/st-fixture.json \
#     /bin/bash /home/ubuntu/software-tracker/check.sh

set -euo pipefail

HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="${ST_TRACKER_DATA_DIR:-/home/ubuntu/software-tracker}"
PY="${ST_TRACKER_PYTHON:-python3}"
NOTIFY="${ST_TRACKER_NOTIFY:-/home/ubuntu/bark-notify/notify.sh}"

CONFIG="$DATA_DIR/config.json"
JUDGE="$HERE/judge.py"

if [[ ! -r "$CONFIG" ]]; then
  echo "config.json 不可读：$CONFIG" >&2
  exit 2
fi
if [[ ! -f "$JUDGE" ]]; then
  echo "judge.py 不存在：$JUDGE" >&2
  exit 2
fi

# ---------------------------------------------------------------- 1 判定
# 读取 config.json，对每个 status=active 软件做确定性判定（规则判不了标 ai_research，
# 数据源失败标查询失败）；数据源默认为线上 GitHub，可用 ST_TRACKER_SOURCES 指向隔离 fixture。
judgments="$("$PY" "$JUDGE" judge --data-dir "$DATA_DIR" --notify "$NOTIFY")"
if [[ -z "$judgments" || "$judgments" == "[]" ]]; then
  echo "无 status=active 的软件，本轮跳过。"
  exit 0
fi

# ---------------------------------------------------------------- 2 原子写入
# judge.py 以临时文件 + os.replace 原子写 status.json / history.json / 监控执行日志.md，
# 避免前端每 60 秒 fetch 时读到半截文件；history 的 push 字段先占位。
printf '%s\n' "$judgments" | "$PY" "$JUDGE" commit --data-dir "$DATA_DIR"

# ---------------------------------------------------------------- 3 推送
# 三分支都会推送：已发布（版本+链接）/ 未发布（最新 dev-XXX）/ 查询失败（告警）。
# judge.py 调用 notify.sh（凭证仅由该脚本从 600 文件读取），成功后回写 history 的 push 字段，
# 失败记入日志并在下次检查重试；判定结果已在步骤 2 落盘，不会因推送失败丢失。
push_results="$(printf '%s\n' "$judgments" | "$PY" "$JUDGE" push --data-dir "$DATA_DIR" --notify "$NOTIFY")"

# ---------------------------------------------------------------- 4 自停
# 仅「已发布 且 推送成功」的软件在 config.json 标记 done，不再参与后续检查；其他软件不受影响。
printf '%s\n' "$push_results" | "$PY" "$JUDGE" finalize --data-dir "$DATA_DIR"

echo "检查完成：$(printf '%s' "$judgments" | "$PY" -c 'import json,sys; d=json.load(sys.stdin); print(len(d))') 个软件。"
