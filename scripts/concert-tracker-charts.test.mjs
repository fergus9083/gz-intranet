// T2 统计图表回归：结果集→setData 入参形状、空集、脏数据容错，
// 以及「筛选变化只 setData、不 destroy / 不重建实例、initCharts 不订阅 window.CT」。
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
    this.destroyCalls = 0;
  }
  setData(data, reset) { this.setDataCalls.push({ data, reset }); }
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

function makeElement() {
  return {
    className: '',
    textContent: '',
    dataset: {},
    clientWidth: 480,
    children: [],
    append(...children) { this.children.push(...children); },
    remove() { this.removed = true; },
  };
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

test('单一路径：initCharts 不订阅 window.CT，每个筛选周期每图只 setData 一次且不重建实例', () => {
  globalThis.__ctUplotInstances = [];
  let subscribeCalls = 0;
  globalThis.document = { createElement: makeElement };
  globalThis.window = {
    CT: {
      getFiltered: () => items(),
      subscribe() {
        subscribeCalls += 1;
        throw new Error('charts.mjs 不应订阅 window.CT（页面 notify 会重复更新）');
      },
    },
  };

  const container = makeElement();
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances.slice();
    assert.equal(subscribeCalls, 0);
    assert.equal(created.length, 2);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [1, 1]);
    const grid = container.children[0];
    assert.equal(grid.className, 'ct-charts-grid');

    // 一个筛选周期 = 页面调用一次 updateCharts；每图恰好一次 setData。
    updateCharts([items()[0]]);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.deepEqual(created.map((chart) => chart.setDataCalls.length), [2, 2]);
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
    disposeCharts();
    assert.deepEqual(created.map((chart) => chart.destroyCalls), [1, 1]);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.__ctUplotInstances;
  }
});

test('未初始化时 updateCharts / disposeCharts / initCharts(null) 均不抛错', () => {
  assert.doesNotThrow(() => updateCharts(items()));
  assert.doesNotThrow(() => disposeCharts());
  assert.doesNotThrow(() => initCharts(null));
});
