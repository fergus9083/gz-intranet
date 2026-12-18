/*
 * 演唱会行程页纯数据适配层（只读、无 DOM、无网络）。
 *
 * 导出形状：
 *   adapt({status, history, artists}) -> {items, undisclosed, groups, all}
 *   filterItems(items, {month, region, query}) -> 过滤后的 items（不改入参）
 *   regionOf(city) -> regions.json 的大区名，未命中 -> fallback「其他」
 *   isHighlight(time, now) -> 临近开票时间距今 0–7 天（含端点）为 true
 *   timeRank(item) -> 最早可知时间戳；未披露/非法 -> Infinity
 *   formatTime(iso) -> 「YYYY-MM-DD HH:mm」（Asia/Shanghai）
 *
 * 只认采集器的 12 字段与 regions.json：不改数据、不新增数据字段；
 * region / month / highlight / countdown 均为适配期派生值，不写回源数据。
 */
import regions from '../../data/regions.json' with { type: 'json' };

export const UNSET = '未披露';
export const FALLBACK = regions.fallback ?? '其他';
export const HIGHLIGHT_MS = 7 * 86400000;

const TIME_FIELDS = new Set([
  'onsale_at', 'performance_at', 'last_updated_at', 'timestamp', 'added_at',
]);

const FIELD_LABELS = {
  id: '标识',
  artist: '艺人',
  city: '城市',
  venue: '场地',
  platform: '平台',
  status: '状态',
  price_range: '票价',
  onsale_at: '开售',
  performance_at: '演出',
  last_updated_at: '更新',
  source_url: '来源',
  notes: '备注',
};

// 展示顺序：先按页面的固定字段序，再补上数据里多出来的键（一个都不丢）。
const PREFERRED_ORDER = Object.keys(FIELD_LABELS);

function parseTime(value) {
  if (value === null || value === undefined || value === '' || value === UNSET) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/* ISO 时间 → 「YYYY-MM-DD HH:mm」（Asia/Shanghai）；空值或非法值返回「未披露」。 */
export function formatTime(iso) {
  const time = parseTime(iso);
  if (time === null) return UNSET;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(time));
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}`;
}

function formatMonth(time) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(time));
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  return `${map.year}-${map.month}`;
}

/* 城市 → 大区：未命中（含空值）归 fallback「其他」。 */
export function regionOf(city) {
  const key = String(city ?? '').trim();
  const table = regions.regions ?? {};
  if (key && Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  const lower = key.toLowerCase();
  for (const [name, region] of Object.entries(table)) {
    if (name.toLowerCase() === lower) return region;
  }
  return FALLBACK;
}

/* 临近开票：给定开票时间距今 0–7 天（含端点）为 true；过期/非法/未披露为 false。 */
export function isHighlight(time, now = Date.now()) {
  const at = parseTime(time);
  if (at === null) return false;
  const base = typeof now === 'number' ? now : Date.parse(now);
  if (Number.isNaN(base) || base === undefined) return false;
  const diff = at - base;
  return diff >= 0 && diff <= HIGHLIGHT_MS;
}

/*
 * 时间排序用：对象取 onsale_at / performance_at（历史条目取 timestamp）
 * 的最早可知时间；标量直接解析。缺失或非法统一为 Infinity，排在最后。
 */
export function timeRank(item) {
  if (item !== null && typeof item === 'object') {
    const times = [item.onsale_at, item.performance_at, item.timestamp]
      .map(parseTime)
      .filter((time) => time !== null);
    if (times.length === 0) return Infinity;
    return Math.min(...times);
  }
  const time = parseTime(item);
  return time === null ? Infinity : time;
}

function humanize(key) {
  return String(key).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || UNSET;
}

function adaptEvent(raw, index, now) {
  const source = raw !== null && typeof raw === 'object' ? raw : {};
  const keys = Object.keys(source);
  const ordered = [
    ...PREFERRED_ORDER.filter((key) => keys.includes(key)),
    ...keys.filter((key) => !PREFERRED_ORDER.includes(key)),
  ];
  const fields = ordered.map((key) => {
    const value = source[key];
    const empty = value === null || value === undefined || value === '';
    return {
      key,
      label: FIELD_LABELS[key] ?? humanize(key),
      value: empty ? UNSET : value,
      display: TIME_FIELDS.has(key) ? formatTime(value) : (empty ? UNSET : String(value)),
    };
  });

  const rank = timeRank(source);
  // 临近开票只看 onsale_at；派生值不写回源数据。
  const highlight = isHighlight(source.onsale_at, now);
  let countdown = null;
  if (highlight) {
    const diff = parseTime(source.onsale_at) - now;
    const days = Math.ceil(diff / 86400000);
    countdown = {
      diff,
      days,
      text: days <= 0 ? '即将开票' : `${days} 天后开票`,
    };
  }

  // 派生值只放在新对象上；源对象的字段（含 12 字段里的 id）一个不改、一个不删。
  return {
    ...source,
    ctId: `ct-${index}`,
    seq: index,
    fields,
    region: regionOf(source.city),
    month: rank === Infinity ? '' : formatMonth(rank),
    highlight,
    countdown,
  };
}

function compareAsc(a, b) {
  const ra = timeRank(a);
  const rb = timeRank(b);
  if (ra === rb) return a.seq - b.seq;
  if (ra === Infinity) return 1;
  if (rb === Infinity) return -1;
  return ra - rb;
}

/*
 * 适配三路只读 JSON：status.events 是采集器的 12 字段场次；
 * history / artists 由页面单独渲染，这里保留签名以便统一入口。
 */
export function adapt({ status, history, artists } = {}) {
  void history;
  void artists;
  const raw = status && Array.isArray(status.events) ? status.events : [];
  const now = Date.now();
  const all = raw.map((event, index) => adaptEvent(event, index, now));
  const items = all.filter((item) => timeRank(item) !== Infinity).sort(compareAsc);
  const undisclosed = all.filter((item) => timeRank(item) === Infinity);
  const groups = [
    { id: 'onsale', content: '开票' },
    { id: 'performance', content: '演出' },
  ];
  return { items, undisclosed, groups, all: all.slice().sort(compareAsc) };
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·・.,/\\\u2010-\u2015\u2212]+/g, '');
}

/* 月份 / 地区 / 艺人城市搜索；空条件视为不过滤，返回新数组。 */
export function filterItems(items, { month, region, query } = {}) {
  const list = Array.isArray(items) ? items : [];
  const wantMonth = month ? String(month) : '';
  const wantRegion = region ? String(region) : '';
  const wantQuery = normalize(query);
  return list.filter((item) => {
    if (wantMonth && item.month !== wantMonth) return false;
    if (wantRegion && item.region !== wantRegion) return false;
    if (wantQuery && !normalize(`${item.artist ?? ''}${item.city ?? ''}`).includes(wantQuery)) {
      return false;
    }
    return true;
  });
}
