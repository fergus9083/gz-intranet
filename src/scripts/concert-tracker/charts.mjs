/*
 * 统计图表（T2）：「按月场次」与「按地区分布」两张 uPlot bars 图。
 *
 * 读取 T1 适配后的同一结果集：页面脚本调用 updateCharts(filtered)，
 * 同时订阅 window.CT 的筛选变化；两条路径最终都走 apply()。
 * 首次 initCharts 创建两个 uPlot 实例，此后筛选变化只 setData，
 * 不 destroy、不重建实例；disposeCharts 才释放。
 *
 * 顶部 import 的 uPlot CSS 由 Vite 抽成同源外链 <link>（CSP style-src 'self'）。
 */
import 'uplot/dist/uPlot.min.css';
import uPlot from 'uplot/dist/uPlot.esm.js';

const FALLBACK_REGION = '其他';
const MONTH_RE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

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

// 脏数据容错：非字符串月份 / 缺日期不入月份桶；地区缺失或非法归「其他」。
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
  { id: 'region', title: '按地区分布', color: '#b69cff', build: regionBarsData },
];

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

/*
 * 创建单个 uPlot 实例。x 用数字下标 + time:false，轴标签由 holder.labels
 * 提供；这样筛选后类别数变化时，只更新 holder 与 setData，实例保持不变。
 */
function createChart(host, def) {
  const holder = { labels: [] };
  const uplot = new uPlot({
    width: Math.max(320, host.clientWidth || 480),
    height: 240,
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
      {
        size: 64,
        values: (_u, values) => values.map((value) => {
          const index = Math.round(value);
          return index >= 0 && index < holder.labels.length ? holder.labels[index] : '';
        }),
      },
      { size: 36 },
    ],
    series: [
      {},
      {
        label: def.title,
        paths: uPlot.paths.bars({ size: [0.6, 90, 1], align: 0, radius: 2 }),
        fill: def.color,
        stroke: def.color,
        width: 1,
        value: (_u, value) => (value == null ? '0' : String(value)),
      },
    ],
    legend: { show: false },
    cursor: { drag: { x: false, y: false, setScale: false }, points: { show: false } },
  }, [[], []], host);
  return { def, holder, uplot };
}

let charts = null;
let unsubscribe = null;

function apply(filtered) {
  if (!charts) return;
  for (const chart of charts) {
    const { labels, data } = chart.def.build(filtered);
    chart.holder.labels = labels;
    chart.uplot.setData(data, true);
  }
}

/* 幂等：重复调用不会重建实例或重复订阅。 */
export function initCharts(container) {
  if (!container || charts) return;
  const grid = node('div', 'ct-charts-grid');
  charts = CHART_DEFS.map((def) => {
    const figure = node('figure', 'ct-chart');
    figure.dataset.ctChart = def.id;
    figure.append(node('figcaption', 'ct-chart-title', def.title));
    const host = node('div', 'ct-chart-canvas');
    figure.append(host);
    grid.append(figure);
    return { ...createChart(host, def), figure };
  });
  container.append(grid);

  const CT = globalThis.window?.CT;
  if (CT && typeof CT.subscribe === 'function') {
    unsubscribe = CT.subscribe((filtered) => apply(filtered));
  }
  apply(CT && typeof CT.getFiltered === 'function' ? CT.getFiltered() : []);
}

export function updateCharts(filtered) {
  apply(filtered);
}

export function disposeCharts() {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  if (!charts) return;
  for (const chart of charts) {
    chart.uplot.destroy();
    chart.figure.remove();
  }
  charts = null;
}
