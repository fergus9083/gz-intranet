// T2 统计图表回归：结果集→setData 入参形状、空集、脏数据容错，
// 以及「筛选变化只 setData、不 destroy / 不重建实例、initCharts 不订阅 window.CT」。
// 本轮新增：uPlot 宽度取真实容器宽度（挂载后量）、回退按视口收敛不使用固定 480px，
// 视口变化经 ResizeObserver 只 setSize、dispose 断开 observer。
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
} = await import('../src/scripts/concert-tracker/charts.mjs');

function items() {
  return [
    { month: '2026-12', region: '华东', artist: 'A' },
    { month: '2026-12', region: '华南', artist: 'B' },
    { month: '2027-01', region: '华东', artist: 'C' },
  ];
}

function makeElement(clientWidth = 343) {
  return {
    className: '',
    textContent: '',
    dataset: {},
    clientWidth,
    children: [],
    append(...children) { this.children.push(...children); },
    remove() { this.removed = true; },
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

test('按地区分布：同结果集按大区计数', () => {
  assert.deepEqual(regionBarsData(items()), {
    labels: ['华东', '华南'],
    data: [[0, 1], [2, 1]],
  });
});

test('两张图消费同一结果集：两周计数合计都等于有效场次数', () => {
  const list = items();
  for (const data of [monthBarsData(list).data, regionBarsData(list).data]) {
    assert.equal(data[1].reduce((sum, count) => sum + count, 0), list.length);
  }
  assert.ok(regionBarsData(list).labels.includes('华东'));
});

test('空结果集与非数组入参返回空 setData 数据，不抛错', () => {
  const empty = { labels: [], data: [[], []] };
  assert.deepEqual(monthBarsData([]), empty);
  assert.deepEqual(regionBarsData(null), empty);
  assert.deepEqual(barsData(undefined, monthKey), empty);
  assert.deepEqual(groupCounts('bad', regionKey), { labels: [], counts: [] });
});

test('脏数据容错：非数字月份 / 缺日期跳过，地区缺失归其他，不抛错', () => {
  const dirty = [
    null,
    undefined,
    42,
    'oops',
    { month: 202612, region: null },
    { month: '2026-13', region: '' },
    { month: '2026-12' },
    { region: '其他' },
    { month: '2026-12', region: '  华东  ' },
  ];
  assert.deepEqual(monthBarsData(dirty), { labels: ['2026-12'], data: [[0], [2]] });
  assert.deepEqual(regionBarsData(dirty), { labels: ['其他', '华东'], data: [[0, 1], [4, 1]] });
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

test('未初始化时 updateCharts / disposeCharts / initCharts(null) 均不抛错', () => {
  assert.doesNotThrow(() => updateCharts(items()));
  assert.doesNotThrow(() => disposeCharts());
  assert.doesNotThrow(() => initCharts(null));
});
