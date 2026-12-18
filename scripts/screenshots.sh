#!/usr/bin/env bash
# 重新生成入口页、密码生成器子页与演唱会行程页的视觉验收截图（B 精密光栅 + 子页 A 青柠微差 + CT C 深空炽光）。
# 依赖：已 npm ci；本机有 Chrome（macOS 默认路径，其他平台用 CHROME=... 覆盖）。
# 指针特效 / reduced-motion / 触屏证据由 scripts/cdp-shot.mjs 的 CDP 模拟生成。
# 页面使用脱敏演示数据（例如 example.site / 常用账号）；截图不含真实账号、路径或调试信息。
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${PORT:-4321}
CHROME=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
export CHROME
URL="http://127.0.0.1:$PORT/"
PGURL="${URL}password-generator/"
CTURL="${URL}concert-tracker/"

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
# 公开仓库用图：采集时替换页面上的内网专属文案（脱敏演示数据），不改产品源码。
shot() { node "$ROOT/scripts/cdp-shot.mjs" --public-demo "$@"; }

# 入口页：静态 375 视口 + 全页、1440 视口
shot --url "$URL"  --width 375  --height 812 --out docs/screenshots/entry-375.png
shot --url "$URL"  --width 375  --height 812 --full-page --out docs/screenshots/entry-375-full.png
shot --url "$URL"  --width 1440 --height 900 --out docs/screenshots/entry-1440.png
# 桌面指针特效（CDP 注入指针坐标）
shot --url "$URL"  --width 1440 --height 900 --pointer 900,380 --out docs/screenshots/entry-1440-pointer.png
# prefers-reduced-motion: reduce
shot --url "$URL"  --width 1440 --height 900 --reduced-motion --out docs/screenshots/entry-1440-reduced.png
# 触屏模拟（粗指针 / 无 hover）；真机 iPhone 仍由 S5 用户确认
shot --url "$URL"  --width 375  --height 812 --touch --out docs/screenshots/entry-375-touch.png

# 密码生成器子页：与入口页同骨架，强调色为 A 青柠微差（--accent #c2ff6b）
shot --url "$PGURL" --width 375  --height 812 --out docs/screenshots/pg-375.png
shot --url "$PGURL" --width 1440 --height 900 --out docs/screenshots/pg-1440.png
shot --url "$PGURL" --width 1440 --height 900 --reduced-motion --out docs/screenshots/pg-1440-reduced.png
shot --url "$PGURL" --width 375  --height 812 --touch --out docs/screenshots/pg-375-touch.png

# 演唱会行程页子页：C 深空炽光（脱敏演示数据，虚构艺人 / 示例域名），桌面 + 375 + reduced-motion。
mkdir -p docs/screenshots/concert-tracker
shot --url "$CTURL" --width 1440 --height 900 --wait 2000 --out docs/screenshots/concert-tracker/ct-1440.png
shot --url "$CTURL" --width 1440 --height 900 --reduced-motion --wait 2000 --out docs/screenshots/concert-tracker/ct-1440-reduced.png
shot --url "$CTURL" --width 375  --height 812 --touch --wait 2000 --out docs/screenshots/concert-tracker/ct-375.png
shot --url "$CTURL" --width 375  --height 812 --full-page --touch --wait 2000 --out docs/screenshots/concert-tracker/ct-375-full.png
shot --url "$CTURL" --width 375  --height 812 --reduced-motion --wait 2000 --out docs/screenshots/concert-tracker/ct-375-reduced.png

echo "已更新 docs/screenshots/entry-*.png、docs/screenshots/pg-*.png 与 docs/screenshots/concert-tracker/ct-*.png"
