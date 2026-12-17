// 指针特效：环境探测、事件与 DOM 写入（有副作用）。
// 纯逻辑在 pointer-mode.js；本文件不发起网络请求、不写存储、不读 cookie。
//
// `initPointerEffect` 接收注入的 document / window，便于在 Node 下用假环境单测；
// 浏览器里由文件末尾自动初始化。
import {
  resolveProfile,
  profileFeatures,
  needsPointer,
  formatCoordinate,
} from './pointer-mode.js';

/**
 * 初始化指针特效。
 * @param {{document?: Document, window?: Window}} env 注入环境；默认浏览器全局。
 * @returns {{apply(): void, dispose(): void}} 手动接口（测试与热替换用）。
 */
export function initPointerEffect(env) {
  const { document, window } = env ?? globalThis;
  const root = document.documentElement;
  const overlay = document.querySelector('[data-pointer-overlay]');
  const readoutX = document.querySelector('[data-pointer-x]');
  const readoutY = document.querySelector('[data-pointer-y]');

  const media = {
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)'),
    hover: window.matchMedia('(hover: hover)'),
    fine: window.matchMedia('(pointer: fine)'),
  };

  let current = null;
  let listening = false;
  let frame = 0;
  let next = null;

  function profile() {
    return resolveProfile({
      reducedMotion: media.reduced.matches,
      hover: media.hover.matches,
      finePointer: media.fine.matches,
    });
  }

  // 每帧最多一次写入：只写 CSSOM 自定义属性与读数文本，帧内不读布局。
  function flush() {
    frame = 0;
    if (!next) return;
    const { x, y } = next;
    next = null;
    root.style.setProperty('--mx', `${x}px`);
    root.style.setProperty('--my', `${y}px`);
    if (readoutX) readoutX.textContent = formatCoordinate(x);
    if (readoutY) readoutY.textContent = formatCoordinate(y);
    if (overlay) overlay.dataset.active = 'true';
  }

  function onPointerMove(event) {
    next = { x: event.clientX, y: event.clientY };
    if (frame === 0) frame = window.requestAnimationFrame(flush);
  }

  // 指针离开视口：读数与图层淡出，坐标保留（不改变布局）。
  function onPointerLeave() {
    if (overlay) delete overlay.dataset.active;
  }

  function listen(on) {
    if (on === listening) return;
    listening = on;
    if (on) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      root.addEventListener('pointerleave', onPointerLeave);
      return;
    }
    window.removeEventListener('pointermove', onPointerMove);
    root.removeEventListener('pointerleave', onPointerLeave);
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    next = null;
    root.style.removeProperty('--mx');
    root.style.removeProperty('--my');
    if (overlay) delete overlay.dataset.active;
  }

  function apply() {
    const resolved = profile();
    if (resolved === current) return;
    current = resolved;
    root.dataset.pointer = resolved;
    const features = profileFeatures(resolved);
    if (overlay) {
      overlay.dataset.features = Object.entries(features)
        .filter(([, on]) => on)
        .map(([name]) => name)
        .join(' ');
    }
    listen(needsPointer(resolved));
  }

  function dispose() {
    for (const query of Object.values(media)) query.removeEventListener('change', apply);
    listen(false);
  }

  apply();
  for (const query of Object.values(media)) query.addEventListener('change', apply);

  return { apply, dispose };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  initPointerEffect();
}
