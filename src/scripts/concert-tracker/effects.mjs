/*
 * 演唱会行程页 · C 深空炽光装饰层（T3）。
 * 只做 DOM 组装 + CSSOM 变量写入；不创建 <style>、不写 style= / on*= 属性。
 * 令牌与动画定义在同源外链 theme.css，这里只挂节点与 reduced-motion 档位。
 * 辉光只限 #ct-timeline 与 #ct-countdown；装饰层 aria-hidden + pointer-events:none。
 *
 * T5 复核点：theme.css 中 .ct-band 的 drop-shadow(0 0 17px)
 * 与 .ct-halo 的 blur(17px) 为多层辉光，掉帧由 T5 用 Lighthouse 复核；
 * 本票不跑 Lighthouse，只在两处留注释。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const TRAIL_PATHS = [
  'M120,62 Q280,20 440,62 T760,62',
  'M260,150 Q420,196 580,150 T900,150',
  'M120,62 Q520,110 440,62',
];

let state = null;

function decorNode(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function buildTrails() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ct-trails');
  svg.setAttribute('viewBox', '0 0 1000 220');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < TRAIL_PATHS.length; i += 1) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', TRAIL_PATHS[i]);
    if (i === 2) path.setAttribute('opacity', '0.5');
    svg.appendChild(path);
  }
  return svg;
}

function buildTimelineDecor() {
  const decor = decorNode('div', 'ct-tl-decor');
  // CSSOM 写入轨道几何（数值，非私有配色；配色由 theme.css 的令牌提供）。
  decor.style.setProperty('--ct-rail-y1', '38%');
  decor.style.setProperty('--ct-rail-y2', '68%');
  decor.appendChild(decorNode('div', 'ct-stars'));
  decor.appendChild(buildTrails());
  for (const side of ['a', 'b']) {
    const rail = decorNode('div', `ct-rail rail-${side}`);
    rail.appendChild(decorNode('div', 'ct-band'));
    decor.appendChild(rail);
  }
  return decor;
}

function applyMotionTier(page, reduced) {
  if (reduced) page.setAttribute('data-ct-motion', 'reduce');
  else page.removeAttribute('data-ct-motion');
}

/*
 * initEffects(): 幂等。由 concert-tracker.astro 在页初调用。
 * 只在本页 .ct-page 内挂装饰节点；找不到页面根时安全返回。
 */
export function initEffects() {
  if (state) return;
  const page = document.querySelector('.ct-page');
  if (!page) return;

  const created = [];

  const timeline = document.getElementById('ct-timeline');
  if (timeline) {
    const decor = buildTimelineDecor();
    timeline.appendChild(decor);
    created.push(decor);
  }

  const countdown = document.getElementById('ct-countdown');
  if (countdown) {
    const halo = decorNode('div', 'ct-halo');
    halo.style.setProperty('--ct-halo-dur', '3.6s'); // CSSOM，非 style= 属性
    countdown.insertBefore(halo, countdown.firstChild);
    created.push(halo);
  }

  // reduced-motion 档位：CSS 媒体查询之外再提供 JS 可切换的 data 档。
  const media = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const onChange = (event) => applyMotionTier(page, Boolean(event.matches));
  if (media) {
    applyMotionTier(page, media.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
    } else if (typeof media.addListener === 'function') {
      media.addListener(onChange);
    }
  }

  state = { page, created, media, onChange };
}

/*
 * disposeEffects(): 由 concert-tracker.astro 在 pagehide 调用。
 * 移除装饰节点、解绑 matchMedia、清掉档位标记，便于重建时回到干净态。
 */
export function disposeEffects() {
  if (!state) return;
  const { page, created, media, onChange } = state;
  if (media) {
    if (typeof media.removeEventListener === 'function') {
      media.removeEventListener('change', onChange);
    } else if (typeof media.removeListener === 'function') {
      media.removeListener(onChange);
    }
  }
  for (const node of created) {
    if (node.parentNode) node.parentNode.removeChild(node);
  }
  page.removeAttribute('data-ct-motion');
  state = null;
}
