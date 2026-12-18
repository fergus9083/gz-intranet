// v0.5.1 视觉返修回归：此前 timeline.mjs 完全没有单测。
// 1) 断言防重叠 / 聚类 / 间距 / 中文月年格式 / 居中模板配置；
// 2) 断言同刻同轨同文案去重（线上叠字「…开票…开票…」）与空白折叠 / 截断；
// 3) 断言不再 fit() 压扁大跨度，改为按数据跨度 setWindow（最左 May 不再被裁）；
// 4) 断言 rangechanged 按跨度切换 cluster；顺带静态断言 theme.css 居中与禁辉光规则。
// vis-timeline / vis-data 的 esnext build 在 node 下无 DOM，这里用 ESM loader hook 桩替换。
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const TIMELINE_STUB = `
export class Timeline {
  constructor(container, items, groups, options) {
    (globalThis.__ctTimelines ??= []).push(this);
    this.container = container; this.items = items; this.groups = groups;
    this.options = options; this.handlers = {}; this.windowCalls = [];
    this.optionCalls = []; this.fitCalls = 0; this.destroyCalls = 0;
    this._window = { start: new Date(0), end: new Date(86400000) };
  }
  on(name, cb) { (this.handlers[name] ??= []).push(cb); }
  emit(name, props) { for (const cb of this.handlers[name] ?? []) cb(props); }
  setWindow(start, end, opts) { this.windowCalls.push({ start, end, opts }); this._window = { start, end }; }
  getWindow() { return this._window; }
  setOptions(opts) { this.optionCalls.push(opts); }
  fit() { this.fitCalls += 1; }
  destroy() { this.destroyCalls += 1; }
}
`;
const DATASET_STUB = `
export class DataSet {
  constructor(rows = []) { this.rows = rows.slice(); (globalThis.__ctDataSets ??= []).push(this); }
  clear() { this.rows = []; this.clearCalls = (this.clearCalls ?? 0) + 1; }
  add(rows) { this.rows.push(...rows); this.addCalls = (this.addCalls ?? 0) + 1; }
}
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.includes('vis-timeline')) {
      return { url: `data:text/javascript,${encodeURIComponent(TIMELINE_STUB)}`, shortCircuit: true };
    }
    if (specifier.includes('vis-data')) {
      return { url: `data:text/javascript,${encodeURIComponent(DATASET_STUB)}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const {
  buildTimelineOptions,
  dedupeRows,
  windowForRows,
  itemTemplate,
  groupTemplate,
  minorLabel,
  majorLabel,
  collapseRepeat,
  shortLabel,
  createTimeline,
  LABEL_MAX_CHARS,
} = await import('../src/scripts/concert-tracker/timeline.mjs');

function rows() {
  return [
    { id: 'a:onsale', group: 'onsale', start: '2026-05-10T02:00:00.000Z', type: 'point', content: '野田愛美 · 开票', className: '' },
    { id: 'b:onsale', group: 'onsale', start: '2026-05-10T02:00:00.000Z', type: 'point', content: '野田愛美 · 开票', className: '' },
    { id: 'a:performance', group: 'performance', start: '2026-06-20T12:00:00.000Z', type: 'point', content: '野田愛美 · 演出', className: '' },
    { id: 'c:onsale', group: 'onsale', start: '2026-12-01T02:00:00.000Z', type: 'point', content: 'Dear Jane · 开票', className: '' },
  ];
}

test('配置：stack/stackSubgroups/margin/cluster/format 全部显式给出，不再依赖默认值', () => {
  const opts = buildTimelineOptions();
  assert.equal(opts.stack, true);
  assert.equal(opts.stackSubgroups, true);
  assert.equal(opts.align, 'center');
  assert.deepEqual(opts.margin, { axis: 24, item: { horizontal: 8, vertical: 10 } });
  assert.equal(opts.maxHeight, 480);
  assert.deepEqual(opts.orientation, { axis: 'top', item: 'top' });
  assert.deepEqual(opts.timeAxis, { scale: 'month', step: 1 });
  assert.equal(opts.showMajorLabels, true);
  assert.equal(opts.cluster.maxItems, 3);
  assert.equal(opts.cluster.showStipes, true);
  assert.equal(opts.cluster.clusterCriteria({ group: 'onsale' }, { group: 'onsale' }), true);
  assert.equal(opts.cluster.clusterCriteria({ group: 'onsale' }, { group: 'performance' }), false);
  assert.equal(typeof opts.format.minorLabels, 'function');
  assert.equal(typeof opts.format.majorLabels, 'function');
  assert.equal(typeof opts.groupTemplate, 'function');
  assert.equal(typeof opts.template, 'function');
});

test('格式：月份 / 年份标签为中文且对 moment 与 Date 都成立', () => {
  const momentLike = { format: () => '', month: () => 4, year: () => 2026 };
  assert.equal(minorLabel(momentLike), '5月');
  assert.equal(majorLabel(momentLike), '2026年');
  assert.equal(minorLabel(new Date(2026, 4, 1)), '5月');
  assert.equal(majorLabel(new Date(2026, 4, 1)), '2026年');
});

test('模板：轨道标签居中类名、item 短标题 + 完整 tooltip，簇也有短标题', () => {
  const track = groupTemplate({ content: '开票' });
  assert.match(track, /^<span class="ct-track-label">开票<\/span>$/);
  const item = itemTemplate({ content: '野田愛美 · 开票', ctCount: 2 });
  assert.match(item, /class="ct-item-label"/);
  assert.match(item, /title="[^"]*共 2 条/);
  assert.match(item, /×2/);
  // 动态文本必须转义，不能把源数据里的 < > 注入 DOM。
  assert.match(itemTemplate({ content: '<img src=x>' }), /&lt;img src=x&gt;/);
  const cluster = itemTemplate({ isCluster: true, items: [{}, {}, {}] });
  assert.match(cluster, /ct-cluster-label/);
  assert.match(cluster, /3 条 · 放大/);
});

test('去重与折叠：同轨同刻同文案只出一条；叠字 / 空白折叠、超长截断', () => {
  const merged = dedupeRows(rows());
  assert.equal(merged.length, 3);
  assert.equal(merged[0].ctCount, 2);
  assert.deepEqual(merged[0].ctIds, ['a:onsale', 'b:onsale']);
  assert.equal(merged[0].content, '野田愛美 · 开票');
  assert.equal(dedupeRows([]).length, 0);
  assert.equal(collapseRepeat('野田愛美 · 开票野田愛美 · 开票'), '野田愛美 · 开票');
  assert.equal(collapseRepeat('A   B'), 'A B');
  assert.equal(shortLabel('野田愛美 · 开票', 2), '野田愛美 · 开票 ×2');
  const longText = Array.from({ length: 20 }, (_, i) => `事件${i}`).join(' · ');
  assert.equal(shortLabel(longText).length, LABEL_MAX_CHARS);
  assert.ok(shortLabel(longText).endsWith('…'));
});

test('取窗：大跨度按数据端点加留白，不再 fit() 压扁 / 裁掉最左标签', () => {
  const window = windowForRows(rows());
  assert.ok(window.start instanceof Date && window.end instanceof Date);
  // 最左事件 2026-05-10，窗口起点必须早于它，且留白足以容纳 5 月标签。
  assert.ok(window.start.getTime() < Date.parse('2026-05-10T02:00:00.000Z') - 14 * 86400000);
  assert.ok(window.end.getTime() > Date.parse('2026-12-01T02:00:00.000Z') + 14 * 86400000);
  assert.equal(windowForRows([]), null);
  const narrow = windowForRows([rows()[0]]);
  assert.ok(narrow.end.getTime() - narrow.start.getTime() >= 30 * 86400000);
});

test('createTimeline：setItems 去重后 setWindow、不 fit；rangechanged 按跨度切换 cluster；select 保留', () => {
  globalThis.__ctTimelines = [];
  globalThis.__ctDataSets = [];
  let selected = null;
  try {
    const api = createTimeline({}, { onSelect: (props) => { selected = props; } });
    const timeline = globalThis.__ctTimelines[0];
    assert.equal(globalThis.__ctTimelines.length, 1);
    assert.equal(timeline.fitCalls, 0);
    api.setItems([
      { ctId: 'a', artist: '野田愛美', onsale_at: '2026-05-10T10:00:00+08:00', performance_at: '2026-06-20T20:00:00+08:00', highlight: true },
      { ctId: 'b', artist: '野田愛美', onsale_at: '2026-05-10T10:00:00+08:00', performance_at: '' },
      { ctId: 'c', artist: 'Dear Jane', onsale_at: '2026-12-01T10:00:00+08:00', performance_at: '' },
      { ctId: 'd', artist: '未 disclosed', onsale_at: '未披露', performance_at: '' },
    ]);
    const stored = globalThis.__ctDataSets[1].rows;
    assert.equal(stored.length, 3); // 4 条原始点 → 1 条同轨同刻同文案重复被合并
    assert.equal(stored.filter((row) => row.ctCount === 2).length, 1);
    assert.ok(stored.some((row) => row.className === 'ct-point-highlight'));
    assert.equal(timeline.fitCalls, 0);
    assert.equal(timeline.windowCalls.length, 1);
    assert.deepEqual(timeline.windowCalls[0].opts, { animation: false });

    timeline.emit('select', { items: ['a:onsale'] });
    assert.deepEqual(selected, { items: ['a:onsale'] });

    // 用户放大到 45 天内 → 取消簇；拉宽到 >45 天 → 启用簇。
    timeline._window = { start: new Date('2026-05-01T00:00:00Z'), end: new Date('2026-05-20T00:00:00Z') };
    timeline.emit('rangechanged', { byUser: true });
    assert.equal(timeline.optionCalls.at(-1).cluster, false);
    timeline._window = { start: new Date('2026-05-01T00:00:00Z'), end: new Date('2026-08-01T00:00:00Z') };
    timeline.emit('rangechanged', { byUser: true });
    assert.equal(timeline.optionCalls.at(-1).cluster.maxItems, 3);
    // 非用户触发（包括我们自己的 setWindow）不改密度配置。
    const before = timeline.optionCalls.length;
    timeline.emit('rangechanged', { byUser: false });
    assert.equal(timeline.optionCalls.length, before);

    api.destroy();
    assert.equal(timeline.destroyCalls, 1);
  } finally {
    delete globalThis.__ctTimelines;
    delete globalThis.__ctDataSets;
  }
});

test('theme.css 静态守卫：轨道 / 月份标签居中；dot 与光带不再叠辉光', () => {
  const css = readFileSync(new URL('../src/styles/concert-tracker/theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.vis-labelset \.vis-inner\s*\{[^}]*text-align:\s*center/s);
  assert.match(css, /\.vis-time-axis \.vis-text\s*\{[^}]*text-align:\s*center/s);
  assert.match(css, /\.vis-dot\s*\{[^}]*box-shadow:\s*none\s*!important/s);
  assert.match(css, /\.vis-item\.vis-point\s*\{[^}]*text-shadow:\s*none\s*!important/s);
  assert.match(css, /\.vis-item\.vis-cluster[^{]*\{[^}]*background:\s*rgba\(10, 4, 16, 0\.92\)/s);
  assert.match(css, /\.ct-page \.ct-band\s*\{[^}]*filter:\s*none/s);
  assert.doesNotMatch(css, /box-shadow:\s*0 0 10px 2px var\(--halo\)/);
  assert.doesNotMatch(css, /drop-shadow\(0 0 var\(--blur\) var\(--halo\)\)/);
});
