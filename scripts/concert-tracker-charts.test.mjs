// T2 统计图表回归：结果集→setData 入参形状、空集、脏数据容错，
// 以及「筛选变化只 setData、不 destroy / 不重建实例、initCharts 不订阅 window.CT」。
// uPlot 宽度取真实容器宽度（挂载后量）、回退按视口收敛不使用固定 480px，
// 视口变化经 ResizeObserver 只 setSize、dispose 断开 observer。
// PJ1 方案 C（地区=城市原值）：「按城市分布」最多约 29 桶，画布按每桶最小宽度
// 展开并在图表容器内横向滚动；桶数变化才 setSize，仍不重建实例。
//
// charts.mjs 顶部静态导入 uPlot CSS 与 esm build；node 无 DOM 也无 CSS 加载器，
// 这里注册 ESM loader hook 把两者替换成最小桩，只验证数据层与实例生命周期。
// 桩测局限：uPlot 实例与 DOM 均为最小桩，无法覆盖真实 canvas 渲染 / bars path /
// 严格 CSP 下的外链 CSS 行为；真实实例与 CSP 交 S5/S7 运行时复核。
import { registerHooks } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const UPLOT_STUB = `
class uPlot {
  constructor(opts, data, host) {
    (globalThis.__ctUplotInstances ??= []).push(this);
    this.opts = opts;
    this.data = data;
    this.host = host;
    this.setDataCalls = [];
    this.sizeCalls = [];
    this.destroyCalls = 0;
  }
  setData(data, reset) { this.setDataCalls.push({ data, reset }); }
  setSize(size) { this.sizeCalls.push(size); }
  destroy() { this.destroyCalls += 1; }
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

const {
  groupCounts,
  barsData,
  monthKey,
  regionKey,
  monthBarsData,
  regionBarsData,
  initCharts,
  updateCharts,
  disposeCharts,
  chartWidthForLabels,
  MIN_BUCKET_WIDTH,
  CHART_BG,
  CHART_AXIS_INK,
  CHART_GRID_INK,
  CHART_TICK_INK,
  CHART_BORDER_INK,
  CHART_FONT,
  FILL_ALPHA,
  axisOptions,
  rgba,
} = await import('../src/scripts/concert-tracker/charts.mjs');

// WCAG 2.2 SC 1.4.3 相对亮度 / 对比度（与验收报告 §6 同公式）。
function luminance(hex) {
  const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg) {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
function alphaOf(color) {
  const found = /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(color);
  return found ? Number(found[1]) : 1;
}

function items() {
  return [
    { month: '2026-12', region: '上海', artist: 'A' },
    { month: '2026-12', region: '深圳', artist: 'B' },
    { month: '2027-01', region: '上海', artist: 'C' },
  ];
}

function cityItems(count) {
  return Array.from({ length: count }, (_, i) => ({
    month: '2026-12',
    region: `城市${i}`,
    artist: `A${i}`,
  }));
}

function makeElement(clientWidth = 343) {
  return {
    className: '',
    textContent: '',
    dataset: {},
    attributes: {},
    clientWidth,
    children: [],
    append(...children) { this.children.push(...children); },
    remove() { this.removed = true; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
  };
}

class ResizeObserverStub {
  constructor(callback) {
    this.callback = callback;
    this.disconnected = 0;
    globalThis.__ctResizeObservers.push(this);
  }
  observe(target) { this.target = target; }
  disconnect() { this.disconnected += 1; }
  fire() { this.callback(); }
}

test('按月场次：x 为类别下标，y 为计数', () => {
  assert.deepEqual(monthBarsData(items()), {
    labels: ['2026-12', '2027-01'],
    data: [[0, 1], [2, 1]],
  });
});

test('按城市分布：同结果集按城市原值计数', () => {
  assert.deepEqual(regionBarsData(items()), {
    labels: ['上海', '深圳'],
    data: [[0, 1], [2, 1]],
  });
});

test('两张图消费同一结果集：两图计数合计都等于有效场次数', () => {
  const list = items();
  for (const data of [monthBarsData(list).data, regionBarsData(list).data]) {
    assert.equal(data[1].reduce((sum, count) => sum + count, 0), list.length);
  }
  assert.ok(regionBarsData(list).labels.includes('上海'));
});

test('空结果集与非数组入参返回空 setData 数据，不抛错', () => {
  const empty = { labels: [], data: [[], []] };
  assert.deepEqual(monthBarsData([]), empty);
  assert.deepEqual(regionBarsData(null), empty);
  assert.deepEqual(barsData(undefined, monthKey), empty);
  assert.deepEqual(groupCounts('bad', regionKey), { labels: [], counts: [] });
});

test('脏数据容错：非数字月份 / 缺日期跳过，城市缺失归其他，不抛错', () => {
  const dirty = [
    null,
    undefined,
    42,
    'oops',
    { month: 202612, region: null },
    { month: '2026-13', region: '' },
    { month: '2026-12' },
    { region: '其他' },
    { month: '2026-12', region: '  上海  ' },
  ];
  assert.deepEqual(monthBarsData(dirty), { labels: ['2026-12'], data: [[0], [2]] });
  assert.deepEqual(regionBarsData(dirty), { labels: ['上海', '其他'], data: [[0, 1], [1, 4]] });
  const snapshot = JSON.stringify(dirty);
  monthBarsData(dirty);
  regionBarsData(dirty);
  assert.equal(JSON.stringify(dirty), snapshot);
});

test('单一路径 + 响应式：宽度取容器实测值，视口变化只 setSize 不重建，update 只 setData，dispose 断开 observer', () => {
  globalThis.__ctUplotInstances = [];
  globalThis.__ctResizeObservers = [];
  let subscribeCalls = 0;
  globalThis.document = { createElement: () => makeElement() };
  globalThis.window = {
    innerWidth: 375,
    CT: {
      getFiltered: () => items(),
      subscribe() {
        subscribeCalls += 1;
        throw new Error('charts.mjs 不应订阅 window.CT（页面 notify 会重复更新）');
      },
    },
  };
  globalThis.ResizeObserver = ResizeObserverStub;

  const container = makeElement();
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances.slice();
    assert.equal(subscribeCalls, 0);
    assert.equal(created.length, 2);
    // 宽度 = 挂载后的真实容器宽度，不是固定 480px。
    assert.deepEqual(created.map((chart) => chart.opts.width), [343, 343]);
    assert.ok(created.every((chart) => chart.opts.width <= 375));
    assert.deepEqual(created.map((chart) => chart.sizeCalls.length), [0, 0]);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [1, 1]);
    const grid = container.children[0];
    assert.equal(grid.className, 'ct-charts-grid');

    // 先挂载再创建：grid 已在 container 内，uPlot host 也在 figure 内。
    assert.equal(grid.children.length, 2);
    const hosts = grid.children.map((figure) => figure.children[1]);
    assert.equal(hosts[0].className, 'ct-chart-canvas');
    // 滚动区键盘可达（WCAG 2.1 A / scrollable-region-focusable）：两图都带焦点与中文标题。
    assert.deepEqual(hosts.map((host) => ({
      tabindex: host.attributes.tabindex,
      role: host.attributes.role,
      ariaLabel: host.attributes['aria-label'],
    })), [
      {
        tabindex: '0',
        role: 'region',
        ariaLabel: '按月场次，内容可横向滚动，可使用方向键或触摸滚动查看全部月份',
      },
      {
        tabindex: '0',
        role: 'region',
        ariaLabel: '按城市分布，内容可横向滚动，可使用方向键或触摸滚动查看全部城市',
      },
    ]);

    // ResizeObserver 监听容器，视口变化只对每张图 setSize 一次，不重建实例。
    const observer = globalThis.__ctResizeObservers[0];
    assert.equal(globalThis.__ctResizeObservers.length, 1);
    assert.equal(observer.target, container);
    for (const host of hosts) host.clientWidth = 309;
    observer.fire();
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.deepEqual(created.map((chart) => chart.sizeCalls.at(-1)), [
      { width: 309, height: 240 },
      { width: 309, height: 240 },
    ]);
    // 同宽度重复触发不再 setSize（避免 ResizeObserver 反馈环）。
    observer.fire();
    assert.deepEqual(created.map((chart) => chart.sizeCalls.length), [1, 1]);

    // 一个筛选周期 = 页面调用一次 updateCharts；每图恰好一次 setData，不 setSize。
    updateCharts([items()[0]]);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [2, 2]);
    assert.deepEqual(created.map((chart) => chart.sizeCalls.length), [1, 1]);
    assert.deepEqual(created[0].setDataCalls.at(-1).data, [[0], [1]]);
    assert.deepEqual(created[1].setDataCalls.at(-1).data, [[0], [1]]);
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [0, 0]);

    // 连续相同结果集：只 setData，不重建实例，也不触发订阅。
    updateCharts([items()[0]]);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.deepEqual(globalThis.__ctUplotInstances, created);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [3, 3]);
    assert.equal(subscribeCalls, 0);

    updateCharts([]);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.at(-1).data), [[[], []], [[], []]]);
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [0, 0]);

    initCharts(container);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.equal(subscribeCalls, 0);

    disposeCharts();
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [1, 1]);
    assert.equal(grid.removed, true);
    assert.equal(observer.disconnected, 1);
    disposeCharts();
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [1, 1]);
    assert.equal(observer.disconnected, 1);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
    delete globalThis.__ctUplotInstances;
    delete globalThis.__ctResizeObservers;
  }
});

test('量不到宽度时回退按视口收敛，绝不使用固定 480px', () => {
  globalThis.__ctUplotInstances = [];
  globalThis.__ctResizeObservers = [];
  globalThis.document = { createElement: () => makeElement(0) };
  globalThis.window = { innerWidth: 375, CT: { getFiltered: () => [] } };
  globalThis.ResizeObserver = ResizeObserverStub;

  const container = makeElement(0);
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances.slice();
    assert.equal(created.length, 2);
    assert.deepEqual(created.map((chart) => chart.opts.width), [311, 311]);
    assert.ok(created.every((chart) => chart.opts.width <= 375));
    assert.ok(created.every((chart) => chart.opts.width !== 480));
    disposeCharts();
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
    delete globalThis.__ctUplotInstances;
    delete globalThis.__ctResizeObservers;
  }
});

test('chartWidthForLabels：桶少保持可见宽度，29 城按每桶最小宽度展开', () => {
  assert.equal(MIN_BUCKET_WIDTH, 36);
  assert.equal(chartWidthForLabels(343, 2), 343);
  assert.equal(chartWidthForLabels(343, 0), 343);
  assert.equal(chartWidthForLabels(343, 29), 29 * MIN_BUCKET_WIDTH);
  assert.equal(chartWidthForLabels(0, 29), 29 * MIN_BUCKET_WIDTH);
});

test('29 城 / 375px：城市图按桶数展开画布、只 setSize 一次，月图不变，滚动限制在图表容器内', () => {
  globalThis.__ctUplotInstances = [];
  globalThis.__ctResizeObservers = [];
  globalThis.document = { createElement: () => makeElement(343) };
  globalThis.window = { innerWidth: 375, CT: { getFiltered: () => cityItems(29) } };
  globalThis.ResizeObserver = ResizeObserverStub;

  const container = makeElement(343);
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances.slice();
    assert.equal(created.length, 2);

    const [monthChart, cityChart] = created;
    assert.deepEqual(created.map((chart) => chart.opts.width), [343, 343]); // 初始按可见宽度创建
    assert.deepEqual(monthChart.sizeCalls, []); // 月图桶少，不扩宽
    // 城市图 29 桶 -> 1044px > 375px 容器，靠 setSize 扩宽（stub 不改写 opts.width）
    assert.deepEqual(cityChart.sizeCalls, [{ width: 29 * MIN_BUCKET_WIDTH, height: 240 }]);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [1, 1]);

    const grid = container.children[0];
    assert.equal(grid.children[1].children[0].textContent, '按城市分布');
    // overflow-x 由 theme.css 的 .ct-chart-canvas 规则承接，不写文档级宽度。
    const cityHost = grid.children[1].children[1];
    assert.equal(cityHost.className, 'ct-chart-canvas');
    // 29 城下该容器 scrollWidth > clientWidth，必须自身可聚焦且带标题。
    assert.equal(cityHost.attributes.tabindex, '0');
    assert.equal(cityHost.attributes.role, 'region');
    assert.match(cityHost.attributes['aria-label'], /按城市分布.*方向键.*触摸.*全部城市/);

    disposeCharts();
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [1, 1]);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
    delete globalThis.__ctUplotInstances;
    delete globalThis.__ctResizeObservers;
  }
});

test('未初始化时 updateCharts / disposeCharts / initCharts(null) 均不抛错', () => {
  assert.doesNotThrow(() => updateCharts(items()));
  assert.doesNotThrow(() => disposeCharts());
  assert.doesNotThrow(() => initCharts(null));
});

test('v0.5.1 返修：uPlot 轴文字颜色由 JS 配置给出，canvas 对比度 ≥4.5:1，网格/刻度低 alpha', () => {
  // uPlot issue #561：canvas 轴文字 CSS color / fill 无效，必须在 opts.axes[*].stroke 给色。
  assert.ok(contrast(CHART_AXIS_INK, CHART_BG) >= 4.5);
  assert.ok(contrast('#000000', CHART_BG) < 4.5); // 默认黑字确实不可见，回归证据
  for (const ink of [CHART_GRID_INK, CHART_TICK_INK, CHART_BORDER_INK]) {
    const alpha = alphaOf(ink);
    assert.ok(alpha > 0 && alpha <= 0.35, `${ink} alpha ${alpha} 超出低 alpha 区间`);
  }
  assert.match(CHART_FONT, /12px/);
  assert.equal(FILL_ALPHA <= 0.3, true);
  assert.equal(rgba('#b69cff', FILL_ALPHA), 'rgba(182, 156, 255, 0.28)');

  // 工厂默认值与两张图的真实实例必须一致（防止只在常量里改、实例没跟上）。
  const defaults = axisOptions();
  assert.equal(defaults.stroke, CHART_AXIS_INK);
  assert.equal(defaults.font, CHART_FONT);
  assert.equal(defaults.grid.stroke, CHART_GRID_INK);
  assert.equal(defaults.ticks.stroke, CHART_TICK_INK);
  assert.equal(defaults.border.stroke, CHART_BORDER_INK);

  globalThis.__ctUplotInstances = [];
  globalThis.__ctResizeObservers = [];
  globalThis.document = { createElement: () => makeElement(343) };
  globalThis.window = { innerWidth: 375, CT: { getFiltered: () => items() } };
  globalThis.ResizeObserver = ResizeObserverStub;
  const container = makeElement(343);
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances.slice();
    assert.equal(created.length, 2);
    for (const chart of created) {
      assert.equal(chart.opts.axes.length, 2);
      for (const axis of chart.opts.axes) {
        assert.equal(axis.stroke, CHART_AXIS_INK);
        assert.ok(contrast(axis.stroke, CHART_BG) >= 4.5);
        assert.ok(alphaOf(axis.grid.stroke) <= 0.35);
        assert.ok(alphaOf(axis.ticks.stroke) <= 0.35);
        assert.ok(alphaOf(axis.border.stroke) <= 0.35);
      }
      assert.ok(['#6fd3ff', '#b69cff'].includes(chart.opts.series[1].stroke));
      assert.equal(alphaOf(chart.opts.series[1].fill), FILL_ALPHA);
    }
    disposeCharts();
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
    delete globalThis.__ctUplotInstances;
    delete globalThis.__ctResizeObservers;
  }
});
