/*
 * 薄封装：vis-timeline（esnext build）+ vis-data DataSet。
 * 上轨「开票」与下轨「演出」共用同一条时间刻度；不读 JSON，
 * 只消费 adapter 的 {items, groups} 形状（item 含 artist / onsale_at /
 * performance_at / id / highlight）。未披露场次不带 start，不会出现在轴上。
 *
 * v0.5.1 视觉返修（线上 v0.5.0 截图缺陷）：
 *  1) stack + stackSubgroups + margin 让同刻 point 上下避让；不再 fit() 压扁大跨度，
 *     改为按数据跨度加留白显式 setWindow（否则最左月份标签被容器裁掉）。
 *  2) template/groupTemplate 做空白折叠 + 重复段折叠 + 截断，完整信息进 tooltip；
 *     setItems 先按「轨道 + 时刻 + 文案」去重，同一份 label 只渲染一次（×N 计数）。
 *  3) cluster + rangechanged 按跨度切换密度；密集时合并为簇，放大后再展开。
 *  4) format/timeAxis 显式给中文月/年标签，配合 theme.css 的 text-align:center 居中。
 */
import { Timeline } from 'vis-timeline/esnext';
import { DataSet } from 'vis-data/esnext';

const MIN_SPAN_MS = 30 * 86400000;
const WINDOW_PAD_RATIO = 0.12;
export const LABEL_MAX_CHARS = 22;

function validTime(value) {
  if (value === null || value === undefined || value === '' || value === '未披露') return '';
  const time = Date.parse(value);
  return Number.isNaN(time) ? '' : new Date(time).toISOString();
}

function normalizeText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

/*
 * 折叠紧挨着的重复段：「A · 开票A · 开票」→「A · 开票」。
 * 数据层的重复由 setItems 去重；这里是兜底，防别的入口拼出叠字。
 */
export function collapseRepeat(text) {
  const value = normalizeText(text);
  const half = Math.floor(value.length / 2);
  for (let length = 2; length <= half; length += 1) {
    const part = value.slice(0, length);
    if (value === part.repeat(Math.floor(value.length / length))) return part;
  }
  return value;
}

/* 短标签只显示一次；完整文案放 title，重叠项由 count 标 ×N。 */
export function shortLabel(text, count = 1) {
  let value = collapseRepeat(text);
  if (value.length > LABEL_MAX_CHARS) value = `${value.slice(0, LABEL_MAX_CHARS - 1)}…`;
  const copies = Math.max(1, Number(count) || 1);
  return copies > 1 ? `${value} ×${copies}` : value;
}

/* vis-timeline 把 template 返回值当 HTML 注入：所有动态文本必须转义。 */
export function itemTemplate(item) {
  const data = item ?? {};
  if (data.isCluster) {
    const count = Array.isArray(data.items) ? data.items.length : 0;
    const tip = `${count} 条重叠事件，放大查看`;
    return `<span class="ct-item-label ct-cluster-label" title="${escapeHtml(tip)}">${escapeHtml(`${count} 条 · 放大`)}</span>`;
  }
  const full = normalizeText(data.ctFull ?? data.content ?? '');
  const count = Math.max(1, Number(data.ctCount) || 1);
  const tip = count > 1 ? `${full}（共 ${count} 条重叠，时间相同）` : full;
  return `<span class="ct-item-label" title="${escapeHtml(tip)}">${escapeHtml(shortLabel(full, count))}</span>`;
}

export function groupTemplate(group) {
  return `<span class="ct-track-label">${escapeHtml(normalizeText(group?.content))}</span>`;
}

function momentValue(value) {
  return value && typeof value.format === 'function' ? value : new Date(value);
}

/* vis-timeline 传给 format 的是 moment（也可能被别处传成 Date），两种都兼容。 */
export function minorLabel(date) {
  const value = momentValue(date);
  const month = typeof value.format === 'function' ? value.month() + 1 : value.getMonth() + 1;
  return `${month}月`;
}

export function majorLabel(date) {
  const value = momentValue(date);
  const year = typeof value.format === 'function' ? value.year() : value.getFullYear();
  return `${year}年`;
}

export const CLUSTER_OPTIONS = Object.freeze({
  maxItems: 3,
  showStipes: true,
  titleTemplate: '{count} 条重叠事件，放大查看',
  clusterCriteria: (first, second) => first?.group === second?.group,
});

/* 可被单测直接断言的配置工厂：createTimeline 与实际渲染用同一份。 */
export function buildTimelineOptions() {
  return {
    stack: true,
    stackSubgroups: true,
    align: 'center',
    horizontalScroll: true,
    zoomKey: 'ctrlKey',
    orientation: { axis: 'top', item: 'top' },
    showCurrentTime: true,
    showMajorLabels: true,
    timeAxis: { scale: 'month', step: 1 },
    format: { minorLabels: minorLabel, majorLabels: majorLabel },
    groupTemplate,
    template: itemTemplate,
    maxHeight: 480,
    margin: { axis: 24, item: { horizontal: 8, vertical: 10 } },
    cluster: { ...CLUSTER_OPTIONS },
  };
}

/* 同刻同轨同文案只渲染一次；重复项进入 ×N 计数与 tooltip，不叠印。 */
export function dedupeRows(rows) {
  const seen = new Map();
  const result = [];
  for (const row of rows) {
    const key = `${row.group}\u0000${row.start}\u0000${normalizeText(row.content)}`;
    const hit = seen.get(key);
    if (hit) {
      hit.ctCount += 1;
      hit.ctIds.push(row.id);
      hit.className ||= row.className;
      continue;
    }
    const kept = { ...row, ctCount: 1, ctIds: [row.id], ctFull: normalizeText(row.content) };
    seen.set(key, kept);
    result.push(kept);
  }
  return result;
}

/* 用数据跨度 + 留白取窗，替代 fit()：既保留月份上下文，也不裁掉最左标签。 */
export function windowForRows(rows) {
  const times = rows
    .map((row) => Date.parse(row.start))
    .filter((time) => Number.isFinite(time));
  if (times.length === 0) return null;
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(max - min, MIN_SPAN_MS);
  const pad = Math.max(MIN_SPAN_MS / 2, span * WINDOW_PAD_RATIO);
  return { start: new Date(min - pad), end: new Date(max + pad) };
}

/*
 * createTimeline(container, {onSelect})
 * onSelect(props) 收到 vis-timeline 的 select 事件参数（props.items 为 item id 列表）。
 * 返回 {setItems, destroy} 供页面在筛选与刷新时调用。
 */
export function createTimeline(container, { onSelect } = {}) {
  const groups = new DataSet([
    { id: 'onsale', content: '开票' },
    { id: 'performance', content: '演出' },
  ]);
  const items = new DataSet([]);
  const timeline = new Timeline(container, items, groups, buildTimelineOptions());

  if (typeof onSelect === 'function') {
    timeline.on('select', (props) => onSelect(props));
  }

  // 跨度大时合并同轨重叠项；放大回细粒度后恢复堆叠，避免密集点糊成白块。
  timeline.on('rangechanged', ({ byUser }) => {
    if (!byUser) return;
    const { start, end } = timeline.getWindow();
    const spanDays = (Date.parse(end) - Date.parse(start)) / 86400000;
    timeline.setOptions({
      stack: true,
      cluster: spanDays > 45 ? { ...CLUSTER_OPTIONS } : false,
    });
  });

  return {
    // 只接受已适配、已过滤的数据；不碰 JSON、不碰采集器字段。
    setItems(adaptedItems) {
      const list = Array.isArray(adaptedItems) ? adaptedItems : [];
      const rows = [];
      for (const item of list) {
        const label = item.artist || '未披露';
        const onsale = validTime(item.onsale_at);
        const performance = validTime(item.performance_at);
        if (onsale) {
          rows.push({
            id: `${item.ctId}:onsale`,
            group: 'onsale',
            start: onsale,
            type: 'point',
            content: `${label} · 开票`,
            className: item.highlight ? 'ct-point-highlight' : '',
          });
        }
        if (performance) {
          rows.push({
            id: `${item.ctId}:performance`,
            group: 'performance',
            start: performance,
            type: 'point',
            content: `${label} · 演出`,
            className: '',
          });
        }
      }
      items.clear();
      items.add(dedupeRows(rows));
      // 不再 timeline.fit()：大跨度会被压扁、最左 May 标签还会被 overflow:hidden 裁掉。
      const window = windowForRows(rows);
      if (window) timeline.setWindow(window.start, window.end, { animation: false });
    },
    destroy() {
      timeline.destroy();
    },
  };
}
