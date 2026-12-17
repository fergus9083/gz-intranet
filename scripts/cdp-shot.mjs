#!/usr/bin/env node
// 通过 Chrome DevTools Protocol 截图：支持视口 / 全页、指针注入、媒体与触屏模拟。
// 依赖本机 Chrome；不写入 package.json。
//
// 用法：
//   node scripts/cdp-shot.mjs --url http://127.0.0.1:4321/ --out docs/screenshots/entry-1440.png \
//     [--width 1440] [--height 900] [--full-page] [--pointer 900,380] \
//     [--reduced-motion] [--touch] [--public-demo] [--wait 1200]
// --public-demo：采集前只替换页面上的内网专属文案为通用演示文案（脱敏演示数据），不改产品源码。
//
// Chrome 路径：$CHROME，默认 macOS 的 Google Chrome；找不到时尝试 PATH 里的 google-chrome。
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  return value === undefined || value.startsWith('--') ? true : value;
}

const url = arg('url');
const out = arg('out');
const width = Number(arg('width', 1440));
const height = Number(arg('height', 900));
const fullPage = arg('full-page', false) === true;
const pointer = arg('pointer', null);
const reducedMotion = arg('reduced-motion', false) === true;
const touch = arg('touch', false) === true;
const publicDemo = arg('public-demo', false) === true;
const wait = Number(arg('wait', 1200));

if (!url || !out) {
  console.error('用法：node scripts/cdp-shot.mjs --url <url> --out <png> [--width 1440] [--height 900] [--full-page] [--pointer x,y] [--reduced-motion] [--touch]');
  process.exit(2);
}

const candidates = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'google-chrome',
  'chromium',
].filter(Boolean);
const chrome = candidates.find((candidate) =>
  candidate.includes('/') ? existsSync(candidate) : true,
);
if (!chrome) {
  console.error('找不到 Chrome：用 CHROME=/path/to/chrome 指定');
  process.exit(2);
}

const userDataDir = mkdtempSync(join(tmpdir(), 'cdp-shot-'));
const chromeProc = spawn(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let ws;
try {
  // Chrome 把实际调试端口写进 <user-data-dir>/DevToolsActivePort（第一行）。
  const portFile = join(userDataDir, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 100 && port === null; i++) {
    if (existsSync(portFile)) {
      port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
    } else {
      await sleep(100);
    }
  }
  if (!port) throw new Error('Chrome 未就绪（没有 DevToolsActivePort）');

  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve) => {
      const messageId = ++id;
      pending.set(messageId, resolve);
      ws.send(
        JSON.stringify({ id: messageId, method, params, ...(sessionId ? { sessionId } : {}) }),
      );
    });

  const { result: created } = await send('Target.createTarget', { url: 'about:blank' });
  const targetId = created.targetId;
  const attached = await send('Target.attachToTarget', { targetId, flatten: true });
  const session = attached.result.sessionId;

  await send('Page.enable', {}, session);
  await send('Runtime.enable', {}, session);
  await send(
    'Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: width < 600 },
    session,
  );
  if (touch) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, session);
  }
  if (reducedMotion) {
    await send(
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
      session,
    );
  }
  await send('Page.navigate', { url }, session);
  await sleep(wait);

  if (publicDemo) {
    // 脱敏演示数据：只改 DOM 文本节点，保留元素结构与样式；产品源码不动。
    await send('Runtime.evaluate', {
      expression: `(() => {
        const pairs = [
          ['仅内网可访问 · 个人内容入口 · 静态直出', 'Self-hosted · static · local-first / 自托管 · 静态直出 · 本地优先'],
          ['内网自用 · 无外部资源 · 静态直出', 'No external assets · static output / 无外部资源 · 静态直出'],
          ['SYS.INTRANET // TOOL 01', 'HOME // TOOL 01'],
          ['内网导航', 'Homebase'],
          ['ONLINE', 'DEMO']
        ];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          for (const [from, to] of pairs) {
            if (node.nodeValue.includes(from)) node.nodeValue = node.nodeValue.split(from).join(to);
          }
        }
      })()`,
    }, session);
  }

  if (pointer) {
    const [x, y] = pointer.split(',').map(Number);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }, session);
    await sleep(400); // 等 opacity 过渡结束
  }

  let clip;
  if (fullPage) {
    const metrics = await send('Page.getLayoutMetrics', {}, session);
    const content = metrics.result.cssContentSize;
    clip = { x: 0, y: 0, width: Math.ceil(content.width), height: Math.ceil(content.height), scale: 1 };
  }
  const shot = await send(
    'Page.captureScreenshot',
    { format: 'png', ...(clip ? { captureBeyondViewport: true, clip } : {}) },
    session,
  );
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(`已保存 ${out}（${width}×${height}${fullPage ? ' 全页' : ''}${pointer ? ` 指针 ${pointer}` : ''}${reducedMotion ? ' reduced-motion' : ''}${touch ? ' 触屏' : ''}${publicDemo ? ' 脱敏演示文案' : ''}）`);

  await send('Target.closeTarget', { targetId });
} finally {
  if (ws) ws.close();
  chromeProc.kill();
  try {
    rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // Chrome 退出时仍在写 profile：清理尽力而为，临时目录由系统回收。
  }
}
