/*
 * 统计图表（T2）：「按月场次」与「按城市分布」两张 uPlot bars 图。
 *
 * 读取 T1 适配后的同一结果集：筛选变化只走页面 updateCharts(filtered)
 * 单一路径（不在本模块订阅 window.CT，避免与页面 notify 重复更新）；
 * initCharts 初次填充可读 window.CT.getFiltered()。
 * 首次 initCharts 创建两个 uPlot 实例，此后每个筛选周期每图只 setData 一次，
 * 不 destroy、不重建实例；disposeCharts 才释放并移除自建容器。
 *
 * PJ1 产品决策（方案 C）：地区=城市原值，最多约 29 桶。375px 下每桶按最小宽度
 * 展开画布，滚动由 .ct-chart-canvas 的 overflow-x 限制在图表容器内，不产生
 * 文档级横向滚动；桶数变化时才 setSize，仍然只 setData 一次、不重建实例。
 *
 * 顶部 import 的 uPlot CSS 由 Vite 抽成同源外链 <link>（CSP style-src 'self'）。
 */
import 'uplot/dist/uPlot.min.css';
import uPlot from 'uplot/dist/uPlot.esm.js';

const FALLBACK_REGION = '其他';
const MONTH_RE = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const CHART_HEIGHT = 240;
// 城市桶在 375px 下按每桶最小宽度展开；溢出只在图表容器内滚动。
export const MIN_BUCKET_WIDTH = 36;

/*
 * v0.5.1 返修：uPlot 的轴文字 / 网格 / 刻度画在 canvas 上，CSS `fill/color` 无效
 * （uPlot issue #561，作者原话）。所有颜色必须在本文件显式写进 opts。
 * CHART_BG 是面板令牌 --panel rgba(28,12,34,.74) 叠在 --bg #0a0410 上的有效底色，
 * 与视觉回归脚本的对比度计算共用同一常量。
 */
export const CHART_BG = '#170A1D';
export const CHART_AXIS_INK = '#E8E0F5'; // vs #170A1D ≈ 14.5:1（视觉回归实测见验收报告）
export const CHART_GRID_INK = 'rgba(216, 203, 239, 0.14)';
export const CHART_TICK_INK = 'rgba(216, 203, 239, 0.30)';
export const CHART_BORDER_INK = 'rgba(216, 203, 239, 0.24)';
export const CHART_FONT = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
export const FILL_ALPHA = 0.28; // 柱填充低 alpha，防过曝；描边用实色。

export function rgba(hex, alpha) {
  const value = String(hex).replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/*
 * 轴配置工厂：主题切换不支持运行时改 font / side（uPlot d.ts 明确注释），
 * 只能整体重建 opts / 重建实例；本页只有 C 一套暗色主题，故常量即可。
 */
export function axisOptions(overrides = {}) {
  return {
    font: CHART_FONT,
    stroke: CHART_AXIS_INK,
    gap: 6,
    grid: { show: true, stroke: CHART_GRID_INK, width: 1 },
    ticks: { show: true, stroke: CHART_TICK_INK, width: 1, size: 5 },
    border: { show: true, stroke: CHART_BORDER_INK, width: 1 },
    ...overrides,
  };
}

/*
 * uPlot 宽度：优先用真实容器宽度（挂载后再量），回退按视口收敛并留保守边距，
 * 绝不使用固定 480px——那会在 375px 视口溢出内容区造成横向滚动。
 */
function chartWidth(host, container) {
  const measured = host?.clientWidth || container?.clientWidth || 0;
  if (measured > 0) return measured;
  const viewport = Number(globalThis.window?.innerWidth) || 0;
  return viewport > 0 ? Math.max(1, viewport - 64) : 280;
}

/*
 * 画布宽度：桶数少时保持可见宽度；桶数多时按每桶最小宽度展开。
 * 月图桶数少不受影响；城市图 29 桶 -> 29*36=1044px，由容器溢出滚动承接，
 * 不改变 documentElement.scrollWidth。
 */
export function chartWidthForLabels(visibleWidth, labelCount) {
  const base = Number.isFinite(visibleWidth) && visibleWidth > 0 ? visibleWidth : 0;
  const needed = Number.isFinite(labelCount) && labelCount > 0 ? labelCount * MIN_BUCKET_WIDTH : 0;
  return Math.max(base, needed);
}

// 两张图共用的最终 setData 入参构造：x 为类别下标，y 为计数。
// 空结果集返回空数组，uPlot 以 null 范围渲染空图，不抛错。
export function groupCounts(items, keyOf) {
  const counts = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const key = keyOf(item);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const labels = [...counts.keys()].sort();
  return { labels, counts: labels.map((label) => counts.get(label)) };
}

export function barsData(items, keyOf) {
  const { labels, counts } = groupCounts(items, keyOf);
  return { labels, data: [labels.map((_, index) => index), counts] };
}

// 脏数据容错：非字符串月份 / 缺日期不入月份桶；城市（region 派生值）缺失或非法归「其他」。
// artist 不参与计数，缺失也不影响确定性结果。
export function monthKey(item) {
  if (item === null || typeof item !== 'object') return '';
  const month = item.month;
  return typeof month === 'string' && MONTH_RE.test(month) ? month : '';
}

export function regionKey(item) {
  if (item === null || typeof item !== 'object') return '';
  const region = typeof item.region === 'string' ? item.region.trim() : '';
  return region || FALLBACK_REGION;
}

export function monthBarsData(items) {
  return barsData(items, monthKey);
}

export function regionBarsData(items) {
  return barsData(items, regionKey);
}

const CHART_DEFS = [
  { id: 'month', title: '按月场次', color: '#6fd3ff', build: monthBarsData },
  { id: 'region', title: '按城市分布', color: '#b69cff', build: regionBarsData },
];

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

/*
 * 可滚动图表容器必须键盘可达（WCAG 2.1 A / 2.1.1，axe scrollable-region-focusable）：
 * 桶数多时 .ct-chart-canvas 会成为横向滚动区，若自身不可聚焦、内部也无焦点即违规。
 * 两图统一标记为有名称的 region，并在 aria-label 中说明方向键 / 触摸滚动。
 */
function makeKeyboardScrollable(host, def) {
  const scope = def.id === 'region' ? '城市' : '月份';
  host.setAttribute('tabindex', '0');
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', `${def.title}，内容可横向滚动，可使用方向键或触摸滚动查看全部${scope}`);
}

/*
 * 创建单个 uPlot 实例。x 用数字下标 + time:false，轴标签由 holder.labels
 * 提供；这样筛选后类别数变化时，只更新 holder 与 setData，实例保持不变。
 */
function createChart(host, def, width, container) {
  const holder = { labels: [] };
  const uplot = new uPlot({
    width,
    height: CHART_HEIGHT,
    padding: [12, 12, 0, 0],
    scales: {
      x: {
        time: false,
        range: (_u, min, max) => {
          if (min == null || !Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
          return [min - 0.5, max + 0.5];
        },
      },
      y: {
        range: (_u, _min, max) => [0, Math.max(1, Number.isFinite(max) ? max : 0)],
      },
    },
    axes: [
      axisOptions({
        size: 64,
        values: (_u, values) => values.map((value) => {
          const index = Math.round(value);
          return index >= 0 && index < holder.labels.length ? holder.labels[index] : '';
        }),
      }),
      axisOptions({ size: 36 }),
    ],
    series: [
      {},
      {
        label: def.title,
        paths: uPlot.paths.bars({ size: [0.6, 90, 1], align: 0, radius: 2 }),
        fill: rgba(def.color, FILL_ALPHA),
        stroke: def.color,
        width: 1,
        value: (_u, value) => (value == null ? '0' : String(value)),
      },
    ],
    legend: { show: false },
    cursor: { drag: { x: false, y: false, setScale: false }, points: { show: false } },
  }, [[], []], host);
  return { def, holder, uplot, host, width, container };
}

let charts = null;
let grid = null;
let resizeObserver = null;

/* 只在「可见宽度或桶数变化」时 setSize；不重建实例，也不改变 setData 次数。 */
function resizeTo(chart) {
  const visible = chartWidth(chart.host, chart.container);
  const next = chartWidthForLabels(visible, chart.holder.labels.length);
  if (next > 0 && next !== chart.width) {
    chart.width = next;
    chart.uplot.setSize({ width: next, height: CHART_HEIGHT });
  }
}

function apply(filtered) {
  if (!charts) return;
  for (const chart of charts) {
    const { labels, data } = chart.def.build(filtered);
    chart.holder.labels = labels;
    chart.uplot.setData(data, true);
    resizeTo(chart);
  }
}

/* 幂等：重复调用不会重建实例。不订阅 window.CT，更新只经 updateCharts。 */
export function initCharts(container) {
  if (!container || charts) return;
  grid = node('div', 'ct-charts-grid');
  const pending = CHART_DEFS.map((def) => {
    const figure = node('figure', 'ct-chart');
    figure.dataset.ctChart = def.id;
    figure.append(node('figcaption', 'ct-chart-title', def.title));
    const host = node('div', 'ct-chart-canvas');
    makeKeyboardScrollable(host, def);
    figure.append(host);
    grid.append(figure);
    return { def, host };
  });
  // 先把 grid 挂入 #ct-charts：:empty 伪类失效、容器可量宽，再创建 uPlot。
  container.append(grid);

  const width = chartWidth(pending[0].host, container);
  charts = pending.map(({ def, host }) => createChart(host, def, width, container));

  // 视口变化时只 setSize，不重建实例；disposeCharts 负责断开。
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      for (const chart of charts ?? []) resizeTo(chart);
    });
    resizeObserver.observe(container);
  }

  const CT = globalThis.window?.CT;
  apply(CT && typeof CT.getFiltered === 'function' ? CT.getFiltered() : []);
}

export function updateCharts(filtered) {
  apply(filtered);
}

export function disposeCharts() {
  if (!charts) return;
  resizeObserver?.disconnect();
  resizeObserver = null;
  for (const chart of charts) chart.uplot.destroy();
  grid?.remove();
  grid = null;
  charts = null;
}
