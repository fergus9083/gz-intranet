// T1 数据适配层回归：未披露、城市原值分组（PJ1 方案 C）、≤7 天端点、12 字段、搜索归一化与错误路径。
// 页面级 fetch 错误条（URL / 404 / 非法 JSON / 网络错误、一路失败保留上次渲染、
// status+history 两路成功才清错误）是 DOM 行为，无法在 node 纯函数单测内覆盖；
// 交 S5 用真实浏览器运行时复核，本文件不为它留空断言。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adapt,
  filterItems,
  regionOf,
  isHighlight,
  timeRank,
  formatTime,
  UNSET,
  FALLBACK,
} from '../src/scripts/concert-tracker/adapter.mjs';

const DAY = 86400000;

// 采集器 12 字段的固定键集合与顺序（字段数变动不应让断言漂移）。
const FIELD_KEYS = [
  'id', 'artist', 'city', 'venue', 'platform', 'status',
  'price_range', 'onsale_at', 'performance_at', 'last_updated_at', 'source_url', 'notes',
];

function event(overrides = {}) {
  return {
    id: 'evt-1',
    artist: '林澈',
    city: '上海',
    venue: '梅赛德斯文化中心',
    platform: '大麦',
    status: '已公布',
    price_range: '380-1280',
    onsale_at: '2026-12-20T10:00:00+08:00',
    performance_at: '2027-01-24T19:30:00+08:00',
    last_updated_at: '2026-12-18T09:00:00+08:00',
    source_url: 'https://example.test/event/1',
    notes: '示例场次',
    ...overrides,
  };
}

function load(events) {
  return adapt({ status: { events }, history: { events: [] }, artists: { artists: [] } });
}

test('未披露 timeRank=Infinity，排在末尾且不在轴上', () => {
  const shown = event();
  const hidden = event({ id: 'evt-2', artist: '周野', onsale_at: UNSET, performance_at: '' });
  const result = load([hidden, shown]);

  assert.equal(timeRank(hidden), Infinity);
  assert.equal(timeRank('非法时间'), Infinity);
  assert.equal(timeRank(null), Infinity);
  assert.equal(timeRank(shown), Date.parse(shown.onsale_at));
  assert.equal(result.undisclosed.length, 1);
  assert.equal(result.undisclosed[0].ctId, 'ct-0');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].ctId, 'ct-1');
  assert.equal(result.all.at(-1).ctId, 'ct-0');
  assert.deepEqual(result.groups.map((group) => group.id), ['onsale', 'performance']);
});

test('regionOf 返回城市原值：未知城市也不猜大区，空 / 缺失才归「其他」', () => {
  assert.equal(regionOf('上海'), '上海');
  assert.equal(regionOf('深圳'), '深圳');
  assert.equal(regionOf('火星'), '火星'); // 未知城市按原值成桶，不再是「其他」
  assert.equal(regionOf(' 上海 '), '上海'); // 仅去首尾空白，避免同一城市裂成两桶
  assert.equal(regionOf(''), FALLBACK);
  assert.equal(regionOf(null), FALLBACK);
  assert.equal(regionOf(undefined), FALLBACK);
  assert.equal(load([event({ id: 'x', city: '火星' })]).all[0].region, '火星');
  assert.equal(load([event({ id: 'y', city: '深圳' })]).all[0].region, '深圳');
});

// S7-deploy.md §3.1 核对的服务器真实 29 城（3 命中 + 26 原 fallback）。
const REAL_CITIES = [
  '广州', '佛山', '澳门',
  '东京', '京都', '大阪', '福冈', '冲绳', '北海道', '兵库', '埼玉', '宫城',
  '岐阜', '广岛', '熊本', '爱媛', '爱知', '石川', '神奈川', '福井', '群马',
  '台北', '高雄', '吉隆坡', '雅加达', '马尼拉', '洛杉矶', '中山', '江门',
];

test('服务器 29 城按原值分组：29 桶、无「其他」，且不猜大区', () => {
  const adapted = load(REAL_CITIES.map((city, i) => event({ id: `c-${i}`, city })));
  const buckets = new Set(adapted.all.map((item) => item.region));
  assert.equal(REAL_CITIES.length, 29);
  assert.equal(buckets.size, 29);
  assert.equal(buckets.has(FALLBACK), false);
  for (const city of REAL_CITIES) assert.ok(buckets.has(city), `缺少城市桶 ${city}`);
});

test('临近开票 ≤7 天含端点；过期 / 边界外 / 非法 / 未披露均为 false', () => {
  const t = Date.parse('2026-12-20T10:00:00+08:00');
  const iso = new Date(t).toISOString();
  assert.equal(isHighlight(iso, t), true);
  assert.equal(isHighlight(iso, t - 7 * DAY), true);
  assert.equal(isHighlight(iso, t - 7 * DAY - 1), false);
  assert.equal(isHighlight(iso, t + 1), false);
  assert.equal(isHighlight('not-a-time', t), false);
  assert.equal(isHighlight('', t), false);
  assert.equal(isHighlight(UNSET, t), false);

  const soon = new Date(Date.now() + 3 * DAY).toISOString();
  const adapted = load([event({ id: 'soon', onsale_at: soon, performance_at: UNSET })]);
  assert.equal(adapted.items[0].highlight, true);
  assert.ok(adapted.items[0].countdown);
  assert.ok(adapted.items[0].countdown.days >= 2 && adapted.items[0].countdown.days <= 3);
  assert.equal(adapted.items[0].countdown.text.includes('天后开票'), true);
});

test('12 字段固定键集合不丢且顺序稳定；过滤后仍在', () => {
  const raw = event();
  const adapted = load([raw]);
  const item = adapted.all[0];
  assert.deepEqual(item.fields.map((field) => field.key).slice(0, 12), FIELD_KEYS);
  for (const key of FIELD_KEYS) {
    assert.ok(Object.prototype.hasOwnProperty.call(item, key), `缺少字段 ${key}`);
    assert.ok(item.fields.some((field) => field.key === key), `缺少展示字段 ${key}`);
  }
  assert.equal(formatTime(raw.onsale_at), '2026-12-20 10:00');

  const kept = filterItems([item], { query: '林澈' });
  assert.deepEqual(kept.map((candidate) => candidate.ctId), [item.ctId]);
  for (const key of FIELD_KEYS) {
    assert.ok(Object.prototype.hasOwnProperty.call(kept[0], key));
  }
});

test('adapt 对缺失 / 非法输入不抛错，返回空集合', () => {
  for (const input of [{}, { status: null }, { status: { events: 'bad' } }, null]) {
    const result = input === null ? adapt() : adapt(input);
    assert.deepEqual(result.items, []);
    assert.deepEqual(result.undisclosed, []);
    assert.deepEqual(result.all, []);
    assert.deepEqual(result.groups.map((group) => group.id), ['onsale', 'performance']);
  }
});

test('搜索归一化：忽略大小写 / 空白 / 连接符 / 全角', () => {
  const adapted = load([event({ id: 'a', artist: 'A-Lin', city: '上海' })]).all[0];
  for (const query of [' a lin ', 'Ａ−Ｌｉｎ', 'A-Lin', '上海']) {
    assert.equal(filterItems([adapted], { query }).length, 1, `query=${query}`);
  }
  assert.equal(filterItems([adapted], { query: '北京' }).length, 0);
});

test('filterItems 空条件全部通过；多条件组合与月份/城市（原值）派生值一致，且不改入参', () => {
  const items = load([
    event({ id: 'a' }),
    event({ id: 'b', city: '北京' }),
    event({ id: 'c', artist: '周野', city: '火星' }),
  ]).items;
  const snapshot = items.map((item) => item.ctId);

  assert.deepEqual(filterItems(items).map((item) => item.ctId), snapshot);
  assert.deepEqual(filterItems(items, {}).map((item) => item.ctId), snapshot);
  assert.deepEqual(filterItems(items, { month: '', region: '', query: '' }).map((item) => item.ctId), snapshot);
  assert.deepEqual(filterItems(null, { month: '2026-12' }), []);

  assert.equal(filterItems(items, { month: '2026-12' }).length, 3);
  assert.equal(filterItems(items, { month: '2027-01' }).length, 0);
  assert.equal(filterItems(items, { region: '上海' }).length, 1);
  assert.equal(filterItems(items, { region: '火星' }).length, 1);
  assert.equal(filterItems(items, { region: FALLBACK }).length, 0); // 已知城市不落「其他」
  assert.deepEqual(
    filterItems(items, { month: '2026-12', region: '北京', query: '林澈' }).map((item) => item.ctId),
    ['ct-1'],
  );
  assert.deepEqual(
    filterItems(items, { month: '2026-12', region: '上海', query: '北京' }).map((item) => item.ctId),
    [],
  );
  assert.deepEqual(items.map((item) => item.ctId), snapshot);
});
