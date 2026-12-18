/*
 * 薄封装：vis-timeline（esnext build）+ vis-data DataSet。
 * 上轨「开票」与下轨「演出」共用同一条时间刻度；不读 JSON，
 * 只消费 adapter 的 {items, groups} 形状（item 含 artist / onsale_at /
 * performance_at / id / highlight）。未披露场次不带 start，不会出现在轴上。
 */
import { Timeline } from 'vis-timeline/esnext';
import { DataSet } from 'vis-data/esnext';

function validTime(value) {
  if (value === null || value === undefined || value === '' || value === '未披露') return '';
  const time = Date.parse(value);
  return Number.isNaN(time) ? '' : new Date(time).toISOString();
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
  const timeline = new Timeline(container, items, groups, {
    stack: false,
    horizontalScroll: true,
    zoomKey: 'ctrlKey',
    orientation: { axis: 'top', item: 'top' },
    showCurrentTime: true,
    maxHeight: 320,
    margin: { item: 10, axis: 10 },
  });

  if (typeof onSelect === 'function') {
    timeline.on('select', (props) => onSelect(props));
  }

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
      items.add(rows);
      if (rows.length > 0) timeline.fit();
    },
    destroy() {
      timeline.destroy();
    },
  };
}
