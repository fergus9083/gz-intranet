#!/usr/bin/env bash
# 重新生成 README / 视觉验收用的入口页截图。
# 依赖：已 npm ci；本机有 Chrome（macOS 默认路径，其他平台用 CHROME=... 覆盖）。
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${PORT:-4321}
CHROME=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}

if [ ! -x "$CHROME" ]; then
  if command -v google-chrome >/dev/null 2>&1; then
    CHROME=$(command -v google-chrome)
  else
    echo "找不到 Chrome：$CHROME（用 CHROME=/path/to/chrome 指定）" >&2
    exit 1
  fi
fi

cd "$ROOT"
npm run build

npm run preview -- --port "$PORT" --host 127.0.0.1 >/tmp/intranet-nav-preview.log 2>&1 &
preview=$!
trap 'kill "$preview" 2>/dev/null || true' EXIT

ready=0
for _ in $(seq 1 50); do
  if curl -fsS "http://127.0.0.1:$PORT/" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 0.2
done
[ "$ready" = 1 ] || { echo "preview 未在 10s 内就绪，见 /tmp/intranet-nav-preview.log" >&2; exit 1; }

mkdir -p docs/screenshots
shot() { # <宽> <高> <输出>
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$1,$2" --screenshot="$3" "http://127.0.0.1:$PORT/"
}

shot 375 812 docs/screenshots/entry-375.png
shot 1440 900 docs/screenshots/entry-desktop.png
echo "已更新：docs/screenshots/entry-375.png、docs/screenshots/entry-desktop.png"
