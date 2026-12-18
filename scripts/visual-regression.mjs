#!/usr/bin/env node
/*
 * v0.5.1 视觉回归门禁（可判定、失败非零退出）。
 *
 * 起因：v0.5.0 线上截图暴露 uPlot canvas 轴标签黑字不可见、vis-timeline 同刻
 * 标签叠印 / 演出点糊成白块 / 月份标签错位与最左 May 被裁 / 洋红光带穿字。
 * axe-core 只扫 DOM 纯色背景，canvas 与重叠必须另做像素 + 几何检查
 * （见 交付流水线-2.0/docs/visual-quality-github-research.md §0/§4/§5）。
 *
 * 双轨检查：
 *  A. 配置层（Node，ESM loader hook 桩掉 uPlot/CSS）：axes[*].stroke 对面板底色
 *     对比度 ≥4.5:1，grid/ticks/border 低 alpha，series.fill alpha ≤0.3。
 *  B. 渲染层（Chrome CDP + 自带 PNG 解码，无新增依赖）：
 *     - DOM Range.getClientRects() 两两相交面积 ≤20px²、居中偏差 ≤2px；
 *     - 轴标签条带隐藏文字后取真实背景像素的最差 p10 对比度 ≥4.5:1；
 *     - 近白像素（R/G/B 均 >250）占比 ≤0.5%，防过曝白块；
 *     - 连续两帧像素差异 ≤0.1%（reduced-motion + fonts.ready，无基线依赖）。
 *
 * 覆盖 1440×900 与 375×812 两个视口、按月与按城市两张图、双轨时间轴。
 * 证据：docs/screenshots/concert-tracker/vr-{1440,375}.png（正常帧）、
 *       vr-{1440,375}-noaxis.png（隐藏轴文字后的背景帧）、vr-report.json。
 *
 * 用法：node scripts/visual-regression.mjs [--out <目录，默认 docs/screenshots/concert-tracker>]
 * 退出码：0 全绿；1 有视觉检查失败；2 环境/运行错误（Chrome 缺失、构建缺失等）。
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import { registerHooks } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const OUT_DIR = (() => {
  const i = process.argv.indexOf('--out');
  return i === -1 ? 'docs/screenshots/concert-tracker' : process.argv[i + 1];
})();
const DIST = 'dist';
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 375, height: 812 }];
const LIMITS = Object.freeze({
  contrast: 4.5,
  overlapArea: 20,
  centerOffset: 2,
  nearWhiteRatio: 0.005,
  pixelDiffRatio: 0.001,
  gridAlpha: 0.35,
  fillAlpha: 0.3,
});

/* ── WCAG 2.2 SC 1.4.3（与验收报告 §6 / charts 单测同公式）──────────────── */
const channel = (v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
function contrast(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function rgbOf(color) {
  if (color.startsWith('#')) {
    const h = color.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  return (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
}
function alphaOf(color) {
  const found = /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(color);
  return found ? Number(found[1]) : 1;
}

/* ── 自带 PNG 解码（Chrome 截图为 8-bit RGB/RGBA、非隔行；只用 node:zlib）── */
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
}
function decodePng(buffer) {
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(sig)) throw new Error('不是 PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const chunks = [];
  while (pos + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    if (pos + 12 + length > buffer.length) throw new Error('PNG 块越界');
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') chunks.push(data);
    else if (type === 'IEND') break;
    pos += 12 + length;
  }
  if (!width || !height || bitDepth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) {
    throw new Error(`不支持的 PNG：${width}×${height} depth=${bitDepth} color=${colorType} interlace=${interlace}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('PNG 数据不足');
  const pixels = Buffer.alloc(height * stride);
  let rp = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[rp++];
    const row = raw.subarray(rp, rp + stride);
    rp += stride;
    const cur = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let value = row[x];
      if (filter === 1) value = (value + a) & 255;
      else if (filter === 2) value = (value + b) & 255;
      else if (filter === 3) value = (value + ((a + b) >> 1)) & 255;
      else if (filter === 4) value = (value + paeth(a, b, c)) & 255;
      else if (filter !== 0) throw new Error(`未知 PNG filter ${filter}`);
      cur[x] = value;
    }
  }
  return { width, height, channels, pixels };
}
function pixel(png, x, y) {
  const i = (y * png.width + x) * png.channels;
  return [png.pixels[i], png.pixels[i + 1], png.pixels[i + 2], png.channels === 4 ? png.pixels[i + 3] : 255];
}
function clipRect(png, rect) {
  const x0 = Math.max(0, Math.round(rect.x));
  const y0 = Math.max(0, Math.round(rect.y));
  const x1 = Math.min(png.width, Math.round(rect.x + rect.width));
  const y1 = Math.min(png.height, Math.round(rect.y + rect.height));
  return { x0, y0, x1, y1 };
}
// 隐藏轴文字后的条带：逐像素取 axis ink 对该背景的对比度，返回最差 p10。
function worstP10(png, rect, ink) {
  const { x0, y0, x1, y1 } = clipRect(png, rect);
  const ratios = [];
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const [r, g, b] = pixel(png, x, y);
      ratios.push(contrast(ink, [r, g, b]));
    }
  }
  if (ratios.length === 0) return { p10: 0, samples: 0 };
  ratios.sort((a, b) => a - b);
  return { p10: ratios[Math.floor(ratios.length * 0.1)], samples: ratios.length };
}
function nearWhiteRatio(png, rects) {
  let near = 0;
  let total = 0;
  for (const rect of rects) {
    const { x0, y0, x1, y1 } = clipRect(png, rect);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const [r, g, b] = pixel(png, x, y);
        if (r > 250 && g > 250 && b > 250) near += 1;
        total += 1;
      }
    }
  }
  return { ratio: total ? near / total : 0, near, total };
}
function diffRatio(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return { ratio: 1, diff: -1, sizes: `${a.width}×${a.height} vs ${b.width}×${b.height}` };
  }
  let diff = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  const samples = [];
  const rows = new Map();
  for (let y = 0; y < a.height; y += 1) {
    for (let x = 0; x < a.width; x += 1) {
      const p = pixel(a, x, y);
      const q = pixel(b, x, y);
      if (Math.abs(p[0] - q[0]) > 8 || Math.abs(p[1] - q[1]) > 8 || Math.abs(p[2] - q[2]) > 8) {
        diff += 1;
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
        rows.set(y, (rows.get(y) ?? 0) + 1);
        if (samples.length < 12) samples.push({ x, y, a: p.slice(0, 3), b: q.slice(0, 3) });
      }
    }
  }
  const topRows = [...rows.entries()].sort((m, n) => n[1] - m[1]).slice(0, 6);
  return { ratio: diff / (a.width * a.height), diff,
    bbox: diff ? { minX, minY, maxX, maxY } : null, samples, topRows };
}

/* ── A. 配置层：桩掉 uPlot/CSS 后读真实 opts，不依赖浏览器 ───────────────── */
const UPLOT_STUB = `
class uPlot {
  constructor(opts, data, host) { (globalThis.__vrPlots ??= []).push(this); this.opts = opts; }
  setData() {} setSize() {} destroy() {}
}
uPlot.paths = { bars: () => () => {} };
export default uPlot;
`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,', shortCircuit: true };
    if (specifier.includes('uPlot.esm.js')) {
      return { url: `data:text/javascript,${encodeURIComponent(UPLOT_STUB)}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

function makeElement(clientWidth = 343) {
  return {
    className: '', textContent: '', dataset: {}, attributes: {}, clientWidth, children: [],
    append(...kids) { this.children.push(...kids); },
    remove() { this.removed = true; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
  };
}
async function configLayerCheck() {
  const { initCharts, disposeCharts, CHART_BG, CHART_AXIS_INK, FILL_ALPHA } =
    await import('../src/scripts/concert-tracker/charts.mjs');
  globalThis.__vrPlots = [];
  globalThis.document = { createElement: () => makeElement() };
  globalThis.window = { innerWidth: 1440, CT: { getFiltered: () => [] } };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const failures = [];
  let ink = CHART_AXIS_INK;
  let ratio = 0;
  let gridAlpha = 0;
  let tickAlpha = 0;
  let borderAlpha = 0;
  let fillAlpha = 0;
  let font = '';
  try {
    initCharts(makeElement(902));
    const plots = globalThis.__vrPlots.slice();
    if (plots.length !== 2) failures.push(`uPlot 实例数 ${plots.length} ≠ 2`);
    for (const plot of plots) {
      for (const [index, axis] of plot.opts.axes.entries()) {
        ink = axis.stroke ?? ink;
        ratio = contrast(rgbOf(ink), rgbOf(CHART_BG));
        font = axis.font ?? font;
        gridAlpha = alphaOf(axis.grid?.stroke ?? '');
        tickAlpha = alphaOf(axis.ticks?.stroke ?? '');
        borderAlpha = alphaOf(axis.border?.stroke ?? '');
        if (!(ratio >= LIMITS.contrast)) failures.push(`axis[${index}].stroke=${ink} 对比度 ${ratio.toFixed(2)} < 4.5`);
        if (!(gridAlpha > 0 && gridAlpha <= LIMITS.gridAlpha)) failures.push(`axis[${index}].grid alpha ${gridAlpha} 非低 alpha`);
        if (!(tickAlpha > 0 && tickAlpha <= LIMITS.gridAlpha)) failures.push(`axis[${index}].ticks alpha ${tickAlpha} 非低 alpha`);
        if (!(borderAlpha > 0 && borderAlpha <= LIMITS.gridAlpha)) failures.push(`axis[${index}].border alpha ${borderAlpha} 非低 alpha`);
        if (!/12px/.test(font)) failures.push(`axis[${index}].font=${font} 未显式给出 12px`);
      }
      fillAlpha = alphaOf(plot.opts.series[1].fill);
      if (!(fillAlpha > 0 && fillAlpha <= LIMITS.fillAlpha)) failures.push(`series.fill alpha ${fillAlpha} > 0.3`);
    }
  } finally {
    disposeCharts();
    delete globalThis.__vrPlots;
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
  }
  return {
    passed: failures.length === 0,
    failures,
    axisInk: ink,
    background: CHART_BG,
    contrast: Number(ratio.toFixed(2)),
    gridAlpha, tickAlpha, borderAlpha, fillAlpha, font,
  };
}

/* ── 演示数据：只在内存里由测试服务器发给 /concert-tracker/data/*.json ──── */
function event(artist, city, onsale, performance) {
  return {
    id: `vr-${artist}-${onsale}`, artist, city, venue: '示例场馆', platform: '未披露',
    status: '已官宣', price_range: '未披露', onsale_at: onsale, performance_at: performance,
    source_url: 'https://example.test/event', first_seen_at: '2026-12-18T20:00:00+08:00',
    last_updated_at: '2026-12-18T20:00:00+08:00', confidence: 'official',
  };
}
const DEMO = {
  status: {
    version: 1, updated_at: '2026-12-18T20:00:00+08:00', last_check_at: null, last_error: null,
    events: [
      event('野田愛美', '东京', '2026-05-10T10:00:00+08:00', '2026-06-20T19:30:00+08:00'),
      event('野田愛美', '东京', '2026-05-10T10:00:00+08:00', ''), // 同轨同刻同文案：应合并为 ×2
      event('宇多田ヒカル', '京都', '2026-05-22T10:00:00+08:00', '2026-07-18T19:00:00+08:00'),
      event('Dear Jane', '广州', '2026-06-05T10:00:00+08:00', '2026-08-09T20:00:00+08:00'),
      event('BIGBANG', '大阪', '2026-06-20T10:00:00+08:00', ''),
      event('XG', '上海', '2026-07-11T10:00:00+08:00', '2026-09-12T19:30:00+08:00'),
      event('HYDE', '东京', '2026-08-15T10:00:00+08:00', '2026-10-03T18:00:00+08:00'),
      event('JUJU', '京都', '2026-09-19T10:00:00+08:00', ''),
      event('菊梓喬', '广州', '2026-10-24T10:00:00+08:00', '2026-11-28T20:00:00+08:00'),
      event('林澈', '深圳', '2026-12-20T10:00:00+08:00', '2027-01-24T19:30:00+08:00'),
    ],
  },
  history: { version: 1, events: [] },
  artists: { version: 1, artists: [] },
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.woff2': 'font/woff2',
};
function startServer() {
  const root = resolve(DIST);
  if (!existsSync(root)) throw new Error(`找不到 ${DIST}，请先 npm run build`);
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const demoKey = /^\/concert-tracker\/data\/(status|history|artists)\.json$/.exec(pathname);
    if (demoKey) {
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(DEMO[demoKey[1]]));
      return;
    }
    let file = resolve(root, `.${pathname}`);
    if (pathname.endsWith('/')) file = resolve(root, `.${pathname}index.html`);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    let body;
    try {
      body = readFileSync(file);
    } catch {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  });
  return new Promise((resolveReady) => {
    server.listen(0, '127.0.0.1', () => resolveReady({ server, port: server.address().port }));
  });
}

/* ── B. CDP 会话（沿用 scripts/cdp-shot.mjs 的方式，无新增依赖）─────────── */
function chromePath() {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
  ].filter(Boolean);
  const found = candidates.find((candidate) => candidate.includes('/') ? existsSync(candidate) : true);
  if (!found) throw new Error('找不到 Chrome，用 CHROME=/path/to/chrome 指定');
  return found;
}
function cdp(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  return (method, params = {}, sessionId) => new Promise((resolveDone) => {
    const messageId = ++id;
    pending.set(messageId, resolveDone);
    ws.send(JSON.stringify({ id: messageId, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
async function evaluate(send, session, expression) {
  const response = await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  }, session);
  if (response.result?.exceptionDetails) {
    throw new Error(`Runtime.evaluate 异常：${JSON.stringify(response.result.exceptionDetails)}`);
  }
  return response.result?.result?.value;
}

/* DOM 几何：重叠面积、居中偏差、轴条带矩形、near-white 区域矩形、标签文本。 */
const DOM_METRICS = `(() => {
  const docRect = (el) => { const r = el.getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; };
  const labels = [...document.querySelectorAll('.ct-item-label, .ct-track-label, .vis-time-axis .vis-text')]
    .filter((el) => getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none');
  const entries = [];
  for (const [owner, el] of labels.entries()) {
    const range = document.createRange(); range.selectNodeContents(el);
    for (const r of range.getClientRects()) {
      if (r.width > 0 && r.height > 0) entries.push({ owner, sel: el.className || el.tagName,
        text: (el.textContent || '').trim(), x: r.x + scrollX, y: r.y + scrollY,
        w: r.width, h: r.height });
    }
  }
  const overlaps = [];
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    const a = entries[i], b = entries[j];
    if (a.owner === b.owner) continue; // 同一元素的父/子 rect 天然嵌套，不是叠字
    const iw = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const ih = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const area = iw * ih;
    if (area > 20) overlaps.push({ a: a.text, b: b.text, area: +area.toFixed(2) });
  }
  const centering = [];
  for (const el of document.querySelectorAll('.ct-track-label')) {
    const range = document.createRange(); range.selectNodeContents(el);
    const r = range.getClientRects()[0]; const p = el.closest('.vis-label').getBoundingClientRect();
    if (r) centering.push({ kind: 'track', text: el.textContent,
      dx: +Math.abs((r.x + r.width / 2) - (p.x + p.width / 2)).toFixed(2) });
  }
  for (const el of document.querySelectorAll('.vis-time-axis .vis-text')) {
    const range = document.createRange(); range.selectNodeContents(el);
    const r = range.getClientRects()[0]; const p = el.getBoundingClientRect();
    if (r) centering.push({ kind: 'axis', text: el.textContent,
      dx: +Math.abs((r.x + r.width / 2) - (p.x + p.width / 2)).toFixed(2) });
  }
  const charts = [...document.querySelectorAll('#ct-charts .uplot')].map((el) => docRect(el));
  const strips = charts.map((r) => ({
    x: r.x, y: r.y + r.height - 64, width: r.width, height: 64,
    yAxis: { x: r.x, y: r.y, width: 36, height: r.height },
  }));
  const regions = [docRect(document.getElementById('ct-timeline')), ...charts];
  const repeated = entries.map((e) => e.text).filter((t) => {
    const half = Math.floor(t.length / 2);
    for (let n = 2; n <= half; n++) { const p = t.slice(0, n);
      if (t === p.repeat(Math.floor(t.length / n))) return true; }
    return false;
  });
  return { overlaps, centering, strips, regions, chartCount: charts.length,
    labelCount: entries.length, repeated, entries, docWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth };
})()`;

const HIDE_TEXT_SCRIPT = `(() => {
  const original = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
    if (window.__CT_VR_HIDE_TEXT) return;
    return original.call(this, text, x, y, ...rest);
  };
})();`;

async function runChecksForViewport(send, session, viewport, outDir, axisInk) {
  const { width, height } = viewport;
  await send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: width < 600 }, session);
  await send('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, session);
  await send('Page.navigate', { url: process.env.CT_VR_URL ?? `http://127.0.0.1:${globalThis.__vrPort}/concert-tracker/` }, session);

  // 等字体与两图 canvas 就绪（数据由测试服务器并发返回）。
  for (let i = 0; i < 60; i += 1) {
    const ready = await evaluate(send, session,
      `document.fonts.status === 'loaded' && document.querySelectorAll('#ct-charts .uplot canvas').length >= 2 && document.querySelectorAll('.vis-item').length > 0`);
    if (ready) break;
    await sleep(100);
  }
  // Chrome headless 的 captureBeyondViewport 全页截屏偶发漏画视口外文字（实测帧差 3%），
  // 改为把视口高度临时撑到内容高度、再截「视口截图」——同一张全页图且不触发额外布局。
  const layout = await send('Page.getLayoutMetrics', {}, session);
  const fullHeight = Math.ceil(layout.result.cssContentSize.height) + 8;
  const setMetrics = (pixelWidth) => send('Emulation.setDeviceMetricsOverride',
    { width: pixelWidth, height: fullHeight, deviceScaleFactor: 1, mobile: width < 600 }, session);
  await setMetrics(width);
  await sleep(400);

  const metrics = await evaluate(send, session, DOM_METRICS);
  const failures = [];
  if (metrics.chartCount !== 2) failures.push(`图表数 ${metrics.chartCount} ≠ 2（按月 / 按城市）`);
  if (metrics.docWidth > metrics.viewportWidth) {
    failures.push(`文档横向滚动 ${metrics.docWidth} > ${metrics.viewportWidth}`);
  }
  if (metrics.repeated.length) failures.push(`叠字标签：${JSON.stringify(metrics.repeated.slice(0, 3))}`);
  const maxOverlap = metrics.overlaps.reduce((max, item) => Math.max(max, item.area), 0);
  if (maxOverlap > LIMITS.overlapArea) {
    failures.push(`文字重叠最大 ${maxOverlap.toFixed(2)}px² > 20px²：${JSON.stringify(metrics.overlaps.slice(0, 3))}`);
  }
  const maxCenter = metrics.centering.reduce((max, item) => Math.max(max, item.dx), 0);
  if (maxCenter > LIMITS.centerOffset) {
    failures.push(`居中偏差最大 ${maxCenter.toFixed(2)}px > 2px：${JSON.stringify(metrics.centering.filter((c) => c.dx > 2).slice(0, 3))}`);
  }

  async function capture() {
    const shot = await send('Page.captureScreenshot',
      { format: 'png', animations: 'disabled' }, session);
    const base64 = shot.result.data;
    return { png: decodePng(Buffer.from(base64, 'base64')), base64 };
  }

  // 首次截图后再采两帧，避开布局稳定过程；视口截图无 captureBeyondViewport 漏画问题。
  await capture();
  await sleep(250);
  const normal = await capture();
  const normal2 = await capture();
  const diff = diffRatio(normal.png, normal2.png);
  if (diff.ratio > LIMITS.pixelDiffRatio) {
    failures.push(`连续两帧像素差异 ${(diff.ratio * 100).toFixed(4)}% > 0.1%`);
  }
  const white = nearWhiteRatio(normal.png, metrics.regions);
  if (white.ratio > LIMITS.nearWhiteRatio) {
    failures.push(`近白像素 ${(white.ratio * 100).toFixed(4)}% > 0.5%（过曝白块）`);
  }

  //
  // 隐藏 canvas 轴文字 → 触发 resize 重绘 → 采样真实背景像素（axe 做不到这一步）。
  // uPlot 1.6.32 没有 setOptions，故用注入的 fillText 开关 + ResizeObserver 重绘。
  //
  await evaluate(send, session, 'window.__CT_VR_HIDE_TEXT = true');
  await setMetrics(width + 1);
  await sleep(250);
  const hiddenMetrics = await evaluate(send, session, DOM_METRICS);
  const hidden = await capture();
  const strips = hiddenMetrics.strips.map((strip, index) => {
    const x = worstP10(hidden.png, strip, axisInk);
    const y = worstP10(hidden.png, strip.yAxis, axisInk);
    if (x.samples === 0 || y.samples === 0) failures.push(`第 ${index + 1} 张图轴条带采样为空`);
    if (x.p10 < LIMITS.contrast) failures.push(`图 ${index + 1} X 轴背景 p10 对比度 ${x.p10.toFixed(2)} < 4.5`);
    if (y.p10 < LIMITS.contrast) failures.push(`图 ${index + 1} Y 轴背景 p10 对比度 ${y.p10.toFixed(2)} < 4.5`);
    return {
      chart: index === 0 ? '按月场次' : '按城市分布',
      xAxis: { p10: Number(x.p10.toFixed(2)), samples: x.samples },
      yAxis: { p10: Number(y.p10.toFixed(2)), samples: y.samples },
    };
  });
  await evaluate(send, session, 'window.__CT_VR_HIDE_TEXT = false');
  await setMetrics(width);
  await sleep(150);

  // 证据落盘（只追加更正，不删 v0.5.0 既有证据）。
  mkdirSync(outDir, { recursive: true });
  const tag = `vr-${width}`;
  writeFileSync(join(outDir, `${tag}.png`), Buffer.from(normal.base64, 'base64'));
  writeFileSync(join(outDir, `${tag}-noaxis.png`), Buffer.from(hidden.base64, 'base64'));

  return {
    viewport: `${width}×${height}`,
    passed: failures.length === 0,
    failures,
    overlap: { maxAreaPx2: Number(maxOverlap.toFixed(2)), count: metrics.overlaps.length, pairs: metrics.overlaps.slice(0, 3) },
    centering: { maxOffsetPx: Number(maxCenter.toFixed(2)), count: metrics.centering.length },
    nearWhite: { ratio: Number((white.ratio * 100).toFixed(4)), near: white.near, total: white.total },
    pixelDiff: { ratio: Number((diff.ratio * 100).toFixed(4)), diff: diff.diff, sizes: diff.sizes, bbox: diff.bbox, samples: diff.samples, topRows: diff.topRows },
    strips,
    labels: metrics.labelCount,
    duplicateLabels: metrics.repeated,
    entries: metrics.entries,
    evidence: { normal: `${outDir}/${tag}.png`, noAxis: `${outDir}/${tag}-noaxis.png` },
  };
}

async function main() {
  const config = await configLayerCheck();
  const chrome = chromePath();
  const { server, port } = await startServer();
  globalThis.__vrPort = port;
  const userDataDir = mkdtempSync(join(tmpdir(), 'ct-vr-'));
  let ws;
  let chromeProc;
  const results = [];
  try {
    chromeProc = spawn(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
    ], { stdio: 'ignore' });
    const portFile = join(userDataDir, 'DevToolsActivePort');
    let debugPort = null;
    for (let i = 0; i < 100 && debugPort === null; i += 1) {
      if (existsSync(portFile)) debugPort = readFileSync(portFile, 'utf8').split('\n')[0].trim();
      else await sleep(100);
    }
    if (!debugPort) throw new Error('Chrome 未就绪');
    const version = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();
    ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      ws.addEventListener('open', resolveOpen, { once: true });
      ws.addEventListener('error', rejectOpen, { once: true });
    });
    const send = cdp(ws);
    const created = await send('Target.createTarget', { url: 'about:blank' });
    const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true });
    const session = attached.result.sessionId;
    await send('Page.enable', {}, session);
    await send('Runtime.enable', {}, session);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: HIDE_TEXT_SCRIPT }, session);
    for (const viewport of VIEWPORTS) {
      results.push(await runChecksForViewport(
        send, session, viewport, OUT_DIR, rgbOf(config.axisInk),
      ));
    }
    await send('Target.closeTarget', { targetId: created.result.targetId });
  } finally {
    if (ws) ws.close();
    chromeProc?.kill();
    server.close();
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 尽力而为 */ }
  }

  const passed = config.passed && results.every((result) => result.passed);
  const report = {
    version: 'v0.5.1', generatedAt: new Date().toISOString(), passed,
    config, viewports: results,
    limits: LIMITS,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'vr-report.json'), `${JSON.stringify(report, null, 2)}\n`);

  console.log(`视觉回归：${passed ? '全绿' : '失败'}（${results.map((r) => r.viewport).join(' / ')}）`);
  console.log(`  配置层 axis stroke 对比度 ${config.contrast}:1，grid/ticks/border alpha ${config.gridAlpha}/${config.tickAlpha}/${config.borderAlpha}，fill alpha ${config.fillAlpha}`);
  for (const result of results) {
    console.log(`  ${result.viewport}: 重叠 ${result.overlap.maxAreaPx2}px²、居中 ${result.centering.maxOffsetPx}px、近白 ${result.nearWhite.ratio}%、帧差 ${result.pixelDiff.ratio}%、X/Y 轴 p10 ${result.strips.map((s) => `${s.xAxis.p10}/${s.yAxis.p10}`).join(' / ')}`);
    for (const failure of result.failures) console.error(`    ✖ ${failure}`);
  }
  for (const failure of config.failures) console.error(`  ✖ 配置层 ${failure}`);
  console.log(`  证据：${join(OUT_DIR, 'vr-report.json')}`);
  process.exit(passed ? 0 : 1);
}

main().catch((error) => {
  console.error(`视觉回归运行失败：${error.stack ?? error}`);
  process.exit(2);
});
