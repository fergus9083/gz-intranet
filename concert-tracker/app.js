/*
 * 演唱会行程追踪页前端。
 * 用途：在只读静态页展示关注艺人的演出场次、开售/演出双时间轴与变更流水。
 * 输入：同源的 data/status.json（当前场次）与 data/history.json（变更记录），均为只读 JSON。
 * 输出：渲染 #onsale-timeline、#performance-timeline、#history-feed，并更新 #last-update 与 #error-banner。
 * 调用方式：由 index.html 以 <script src="app.js"></script> 自动加载；每 60 秒自动刷新，无需手工调用。
 */

'use strict';

const REFRESH_MS = 60000;
const HIGHLIGHT_DAYS = 7;
const STATUS_URL = 'data/status.json';
const HISTORY_URL = 'data/history.json';

const UNSET = '未披露';
const EVENT_TYPE_LABELS = {
  new: '新增',
  changed: '变更',
  failed: '失败',
  weekly: '周报'
};

/* 把任意值转成可安全插入 HTML 的文本：转义 & < > " '。 */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ISO 时间 → 「YYYY-MM-DD HH:mm」（Asia/Shanghai）；空值或非法值返回「未披露」。 */
function formatTime(iso) {
  if (!iso || iso === UNSET) return UNSET;
  const time = Date.parse(iso);
  if (isNaN(time)) return UNSET;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(time));
  const map = {};
  parts.forEach(function (part) {
    map[part.type] = part.value;
  });
  return map.year + '-' + map.month + '-' + map.day + ' ' + map.hour + ':' + map.minute;
}

/* 距开售 0–7 天（含边界）时高亮；已过期、无法解析或未披露返回 false。 */
function isHighlight(onsaleAt) {
  if (!onsaleAt || onsaleAt === UNSET) return false;
  const time = Date.parse(onsaleAt);
  if (isNaN(time)) return false;
  const diff = time - Date.now();
  return diff >= 0 && diff <= HIGHLIGHT_DAYS * 86400000;
}

/* 时间排序用：缺失或非法时间视为无穷大，统一排在最后。 */
function timeRank(value) {
  if (!value || value === UNSET) return Infinity;
  const time = Date.parse(value);
  return isNaN(time) ? Infinity : time;
}

/* 按指定字段升序；未披露的场次排在最后。 */
function sortByTimeAsc(list, key) {
  return list.slice().sort(function (a, b) {
    return timeRank(a[key]) - timeRank(b[key]);
  });
}

/* 变更流水按 timestamp 倒序；缺失或非法时间的条目排在最后。 */
function sortHistoryDesc(list) {
  return list.slice().sort(function (a, b) {
    const ta = timeRank(a.timestamp);
    const tb = timeRank(b.timestamp);
    if (ta === tb) return 0;
    if (ta === Infinity) return 1;
    if (tb === Infinity) return -1;
    return tb - ta;
  });
}

/* 一行「标签 + 值」，值统一转义。 */
function fieldHtml(label, value) {
  const text = value == null || value === '' ? UNSET : value;
  return '<div class="kv"><span class="k">' + escapeHtml(label) + '</span>' +
    '<span class="v">' + escapeHtml(text) + '</span></div>';
}

/* 来源链接：仅 http(s) 地址渲染为可点击链接，文字固定为「来源」。 */
function linkHtml(url, text) {
  const safe = String(url == null ? '' : url);
  if (/^https?:\/\//i.test(safe)) {
    return '<a href="' + escapeHtml(safe) + '" target="_blank" rel="noopener">' +
      escapeHtml(text || '来源') + '</a>';
  }
  return escapeHtml(safe === '' ? UNSET : safe);
}

/* 单张场次卡片：展示 12 字段中的全部页面必需字段。 */
function renderEventCard(event) {
  const item = event || {};
  const highlight = isHighlight(item.onsale_at);
  let html = '<article class="concert-card' + (highlight ? ' highlight' : '') + '">';
  html += '<h3 class="concert-artist">' + escapeHtml(item.artist || UNSET) + '</h3>';
  html += '<div class="concert-fields">';
  html += fieldHtml('城市', item.city);
  html += fieldHtml('场地', item.venue);
  html += fieldHtml('平台', item.platform);
  html += fieldHtml('状态', item.status);
  html += fieldHtml('票价', item.price_range);
  html += fieldHtml('开售', formatTime(item.onsale_at));
  html += fieldHtml('演出', formatTime(item.performance_at));
  html += fieldHtml('更新', formatTime(item.last_updated_at));
  html += '</div>';
  html += '<p class="concert-source">' + linkHtml(item.source_url, '来源') + '</p>';
  html += '</article>';
  return html;
}

/* 时间轴：有值场次按时间升序，未披露排在最后。 */
function renderTimeline(container, events, key) {
  if (!container) return;
  if (!Array.isArray(events) || events.length === 0) {
    container.innerHTML = '<p class="empty">暂无场次</p>';
    return;
  }
  container.innerHTML = sortByTimeAsc(events, key).map(renderEventCard).join('');
}

/* 单条变更流水：失败事件加 alert 样式。 */
function renderHistoryItem(event) {
  const item = event || {};
  const type = String(item.event_type || '');
  const label = EVENT_TYPE_LABELS[type] || (type === '' ? '未知' : type);
  let html = '<article class="history-item' + (type === 'failed' ? ' alert' : '') + '">';
  html += '<div class="history-head">';
  html += '<span class="history-time">' + escapeHtml(formatTime(item.timestamp)) + '</span>';
  html += '<span class="history-type">' + escapeHtml(label) + '</span>';
  html += '</div>';
  html += fieldHtml('键', item.key);
  html += fieldHtml('说明', item.note);
  html += fieldHtml('推送', item.push_status);
  html += '<p class="history-source">' + linkHtml(item.source_url, '来源') + '</p>';
  html += '</article>';
  return html;
}

/* 变更流水：按 timestamp 倒序；空记录显示「暂无记录」。 */
function renderHistory(events) {
  const feed = document.getElementById('history-feed');
  if (!feed) return;
  if (!Array.isArray(events) || events.length === 0) {
    feed.innerHTML = '<p class="empty">暂无记录</p>';
    return;
  }
  feed.innerHTML = sortHistoryDesc(events).map(renderHistoryItem).join('');
}

/* 仅同源只读请求；错误信息带 URL 与 HTTP 状态码。 */
function fetchJson(url) {
  return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (response) {
    if (!response.ok) {
      throw new Error(url + ' 返回 HTTP ' + response.status);
    }
    return response.json().catch(function () {
      throw new Error(url + ' 返回的内容不是合法 JSON');
    });
  }, function () {
    throw new Error(url + ' 无法访问（网络错误）');
  });
}

function showError(message) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.textContent = message;
  banner.hidden = false;
}

function clearError() {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.textContent = '';
  banner.hidden = true;
}

function updateLastUpdate(updatedAt) {
  const el = document.getElementById('last-update');
  if (!el) return;
  el.textContent = '最后更新：' + formatTime(updatedAt);
}

/*
 * 并发读取两个 JSON：
 * - 任一路成功就渲染该路，失败的一路保留上一次渲染结果（不清空时间轴）；
 * - 两路都成功时清空错误提示，并用 status.updated_at 更新最后更新时间；
 * - 任一路失败时把含 URL 与状态码的错误显示在 #error-banner。
 */
function loadAll() {
  const errors = [];
  const statusLoad = fetchJson(STATUS_URL).then(function (status) {
    const events = status && Array.isArray(status.events) ? status.events : [];
    renderTimeline(document.getElementById('onsale-timeline'), events, 'onsale_at');
    renderTimeline(document.getElementById('performance-timeline'), events, 'performance_at');
    updateLastUpdate(status && status.updated_at);
  }).catch(function (err) {
    errors.push(err.message);
  });
  const historyLoad = fetchJson(HISTORY_URL).then(function (history) {
    renderHistory(history && history.events);
  }).catch(function (err) {
    errors.push(err.message);
  });
  Promise.all([statusLoad, historyLoad]).then(function () {
    if (errors.length > 0) {
      showError(errors.join('；'));
    } else {
      clearError();
    }
  });
}

setInterval(loadAll, REFRESH_MS);
loadAll();
