// T2 统计图表回归：结果集→setData 入参形状、空集、脏数据容错，
// 以及「筛选变化只 setData、不 destroy / 不重建实例」。
//
// charts.mjs 顶部静态导入 uPlot CSS 与 esm build；node 无 DOM 也无 CSS 加载器，
// 这里注册 ESM loader hook 把两者替换成最小桩，只验证数据层与实例生命周期。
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

test('同一实例：initCharts 只建两次，updateCharts 与订阅变化只 setData', () => {
  globalThis.__ctUplotInstances = [];
  const subscribers = new Set();
  globalThis.document = { createElement: makeElement };
  globalThis.window = {
    CT: {
      getFiltered: () => items(),
      subscribe(callback) {
        subscribers.add(callback);
        return () => subscribers.delete(callback);
      },
    },
  };

  const container = makeElement();
  try {
    initCharts(container);
    const created = globalThis.__ctUplotInstances;
    assert.equal(created.length, 2);
    assert.equal(created[0].setDataCalls.length, 1);
    assert.equal(created[1].setDataCalls.length, 1);

    updateCharts([items()[0]]);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.equal(created[0].setDataCalls.length, 2);
    assert.deepEqual(created[0].setDataCalls.at(-1).data, [[0], [1]]);
    assert.deepEqual(created[1].setDataCalls.at(-1).data, [[0], [1]]);
    assert.equal(created[0].destroyCalls, 0);

    for (const callback of subscribers) callback([]);
    assert.equal(globalThis.__ctUplotInstances.length, 2);
    assert.deepEqual(created[0].setDataCalls.at(-1).data, [[], []]);
    assert.equal(created[0].destroyCalls, 0);

    initCharts(container);
    assert.equal(globalThis.__ctUplotInstances.length, 2);

    disposeCharts();
    assert.equal(created[0].destroyCalls, 1);
    assert.equal(created[1].destroyCalls, 1);
    assert.equal(subscribers.size, 0);
    disposeCharts();
    assert.equal(created[0].destroyCalls, 1);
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
