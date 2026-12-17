#!/usr/bin/env bash
# 重新生成入口页视觉验收截图（B 精密光栅）。
# 依赖：已 npm ci；本机有 Chrome（macOS 默认路径，其他平台用 CHROME=... 覆盖）。
# 指针特效 / reduced-motion / 触屏证据由 scripts/cdp-shot.mjs 的 CDP 模拟生成。
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${PORT:-4321}
CHROME=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
export CHROME
URL="http://127.0.0.1:$PORT/"

if [ ! -x "$CHROME" ] && ! command -v google-chrome >/dev/null 2>&1; then
  echo "找不到 Chrome：$CHROME（用 CHROME=/path/to/chrome 指定）" >&2
  exit 1
fi

cd "$ROOT"
npm run build

# 端口上已有服务时先确认它是本仓库的页面，避免截到别的站点。
# Astro 的 preview 守护进程会复用已运行实例的端口，所以不要盲目再起一个。
if curl -sS -o /dev/null "$URL" 2>/dev/null; then
  if ! curl -fsS "$URL" | grep -q 'data-pointer-overlay'; then
    echo "端口 $PORT 已被其他服务占用；用 PORT=<空闲端口> 重跑，或先 npx astro preview stop" >&2
    exit 1
  fi
  echo "复用已在 $PORT 运行的预览服务"
else
  npm run preview -- --port "$PORT" --host 127.0.0.1 >/tmp/intranet-nav-preview.log 2>&1 &
  preview=$!
  trap 'kill "$preview" 2>/dev/null || true' EXIT

  ready=0
  for _ in $(seq 1 50); do
    if curl -fsS "$URL" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.2
  done
  [ "$ready" = 1 ] || { echo "preview 未在 10s 内就绪，见 /tmp/intranet-nav-preview.log" >&2; exit 1; }
fi

mkdir -p docs/screenshots
shot() { node "$ROOT/scripts/cdp-shot.mjs" --url "$URL" "$@"; }

# 静态：375 视口 + 全页、1440 视口
shot --width 375  --height 812 --out docs/screenshots/entry-375.png
shot --width 375  --height 812 --full-page --out docs/screenshots/entry-375-full.png
shot --width 1440 --height 900 --out docs/screenshots/entry-1440.png
# 桌面指针特效（CDP 注入指针坐标）
shot --width 1440 --height 900 --pointer 900,380 --out docs/screenshots/entry-1440-pointer.png
# prefers-reduced-motion: reduce
shot --width 1440 --height 900 --reduced-motion --out docs/screenshots/entry-1440-reduced.png
# 触屏模拟（粗指针 / 无 hover）；真机 iPhone 仍由 S5 用户确认
shot --width 375  --height 812 --touch --out docs/screenshots/entry-375-touch.png

echo "已更新 docs/screenshots/entry-*.png"
