// 指针特效 DOM 层：用假 document / window 覆盖挂载、卸载、rAF 合并与 CSSOM 写入。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initPointerEffect } from '../src/scripts/pointer-effect.js';

function fakeEnv({ reduced = false, hover = true, fine = true } = {}) {
  const listeners = new Map();
  const mediaListeners = [];
  const style = new Map();
  const root = {
    dataset: {},
    style: {
      setProperty: (key, value) => style.set(key, value),
      removeProperty: (key) => style.delete(key),
    },
    addEventListener: (event, fn) => listeners.set(`root:${event}`, fn),
    removeEventListener: (event) => listeners.delete(`root:${event}`),
  };
  const overlay = { dataset: {} };
  const readoutX = { textContent: '' };
  const readoutY = { textContent: '' };
  const elements = {
    '[data-pointer-overlay]': overlay,
    '[data-pointer-x]': readoutX,
    '[data-pointer-y]': readoutY,
  };
  const document = {
    documentElement: root,
    querySelector: (selector) => elements[selector] ?? null,
  };
  const queries = {
    '(prefers-reduced-motion: reduce)': { matches: reduced },
    '(hover: hover)': { matches: hover },
    '(pointer: fine)': { matches: fine },
  };
  for (const query of Object.values(queries)) {
    query.addEventListener = (event, fn) => mediaListeners.push({ query, event, fn });
    query.removeEventListener = (event, fn) => {
      const index = mediaListeners.findIndex(
        (item) => item.query === query && item.event === event && item.fn === fn,
      );
      if (index >= 0) mediaListeners.splice(index, 1);
    };
  }
  let rafId = 0;
  const frames = new Map();
  const window = {
    matchMedia: (query) => queries[query],
    addEventListener: (event, fn) => listeners.set(`window:${event}`, fn),
    removeEventListener: (event) => listeners.delete(`window:${event}`),
    requestAnimationFrame: (fn) => {
      rafId += 1;
      frames.set(rafId, fn);
      return rafId;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  };
  const runFrame = () => {
    const [id, fn] = [...frames.entries()][0] ?? [];
    if (!fn) return false;
    frames.delete(id);
    fn();
    return true;
  };
  return { document, window, root, overlay, readoutX, readoutY, style, listeners, mediaListeners, queries, frames, runFrame };
}

test('初始 full 档：挂 pointermove / pointerleave，特性四层全开', () => {
  const env = fakeEnv();
  initPointerEffect(env);
  assert.equal(env.root.dataset.pointer, 'full');
  assert.equal(env.overlay.dataset.features, 'reveal spotlight crosshair readout');
  assert.equal(typeof env.listeners.get('window:pointermove'), 'function');
  assert.equal(typeof env.listeners.get('root:pointerleave'), 'function');
});

test('rAF 合并：一帧内多次移动只调度一次，写入最后坐标', () => {
  const env = fakeEnv();
  initPointerEffect(env);
  const move = env.listeners.get('window:pointermove');
  move({ clientX: 10.4, clientY: 20.6 });
  move({ clientX: 11.4, clientY: 21.6 });
  assert.equal(env.frames.size, 1);
  env.runFrame();
  assert.equal(env.style.get('--mx'), '11.4px');
  assert.equal(env.style.get('--my'), '21.6px');
  assert.equal(env.readoutX.textContent, '11');
  assert.equal(env.readoutY.textContent, '22');
  assert.equal(env.overlay.dataset.active, 'true');
  // 下一帧重新调度。
  move({ clientX: 5, clientY: 5 });
  assert.equal(env.frames.size, 1);
});

test('切到 reduced：卸载监听、清 CSSOM、档位与特性更新', () => {
  const env = fakeEnv();
  initPointerEffect(env);
  env.queries['(prefers-reduced-motion: reduce)'].matches = true;
  const change = env.mediaListeners.find((item) => item.event === 'change').fn;
  change();
  assert.equal(env.root.dataset.pointer, 'reduced');
  assert.equal(env.overlay.dataset.features, '');
  assert.equal(env.listeners.has('window:pointermove'), false);
  assert.equal(env.listeners.has('root:pointerleave'), false);
  assert.equal(env.style.has('--mx'), false);
  assert.equal(env.overlay.dataset.active, undefined);
});

test('触屏档不挂指针监听；dispose 移除媒体监听', () => {
  const env = fakeEnv({ hover: false, fine: false });
  const handle = initPointerEffect(env);
  assert.equal(env.root.dataset.pointer, 'touch');
  assert.equal(env.listeners.has('window:pointermove'), false);
  assert.equal(env.mediaListeners.length, 3);
  handle.dispose();
  assert.equal(env.mediaListeners.length, 0);
});
