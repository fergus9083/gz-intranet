// 用 Chrome DevTools Protocol 在真实 CSS 视口（375 / 1440）截图。
// Chrome headless 的 --window-size 最小钳到 500px，故必须走 CDP Emulation。
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'ct-shot-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--remote-allow-origins=*', 'about:blank',
], { stdio: 'ignore' });

let page;
for (let i = 0; i < 60; i++) {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    page = targets.find((t) => t.type === 'page');
    if (page) break;
  } catch {}
  await sleep(100);
}
if (!page) { chrome.kill(); throw new Error('CDP target not ready'); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++seq; pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
const cands = ['a-starflow', 'b-silver', 'c-deepspace'];
const views = [['desktop', 1440, 900], ['375', 375, 812]];
for (const c of cands) {
  for (const [tag, w, h] of views) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `file://${HERE}/cand-ct-${c}.html` });
    await sleep(450);
    const evalRes = await send('Runtime.evaluate', { expression: 'innerWidth+"x"+innerHeight' });
    const { result } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const out = join(HERE, `cand-ct-${c}-${tag}.png`);
    writeFileSync(out, Buffer.from(result.data, 'base64'));
    console.log(`${out.split('/').pop()} viewport=${evalRes.result.result.value}`);
  }
}
ws.close();
chrome.kill();
