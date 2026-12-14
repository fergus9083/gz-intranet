/*
 * 关注列表页前端。
 * 用途：只读展示全部关注对象（输入名、核实原名、别名、团体/个人、添加日期、来源链接、状态）。
 * 输入：同源的 data/artists.json（只读 JSON，由 commit.py 原子写回）。
 * 输出：渲染 #artists-body 表格；失败时在 #error-banner 显示错误并保留旧表格。
 * 调用方式：由 following.html 以 <script src="following.js"></script> 自动加载，无需手工调用。
 */

'use strict';

const ARTISTS_URL = 'data/artists.json';

const EMPTY_CELL = '无';

/* 把任意值转成可安全插入 HTML 的文本：转义 & < > " '。 */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ISO 时间 → 「YYYY-MM-DD」；空值或无法识别时原样转义返回。 */
function formatDate(value) {
  const text = String(value == null ? '' : value);
  const match = /^(\d{4}-\d{2}-\d{2})T/.exec(text);
  return match ? match[1] : text;
}

/* 别名用「、」连接；空数组显示「无」。 */
function formatAliases(aliases) {
  if (!Array.isArray(aliases) || aliases.length === 0) return EMPTY_CELL;
  return aliases.join('、');
}

/* 单个来源链接：仅 http(s) 地址渲染为可点击链接（新窗口打开，不带 opener）。 */
function sourceLinkHtml(url, index, total) {
  const text = String(url == null ? '' : url);
  const label = total > 1 ? '来源' + (index + 1) : '来源';
  if (!/^https?:[/][/]/i.test(text)) {
    return '<span class="cell-empty">' + escapeHtml(text === '' ? EMPTY_CELL : text) + '</span>';
  }
  return '<a href="' + escapeHtml(text) + '" target="_blank" rel="noopener">' +
    escapeHtml(label) + '</a>';
}

/* 来源链接单元格：数组里每一条各自渲染为一个链接。 */
function formatSources(sourceUrls) {
  if (!Array.isArray(sourceUrls) || sourceUrls.length === 0) {
    return '<span class="cell-empty">' + EMPTY_CELL + '</span>';
  }
  return sourceUrls
    .map(function (url, index) {
      return sourceLinkHtml(url, index, sourceUrls.length);
    })
    .join('<br>');
}

/* 单行关注对象：status 原样显示，其余字段做转义与格式化。 */
function renderArtistRow(artist) {
  const item = artist || {};
  return '<tr>' +
    '<td>' + escapeHtml(item.input_name) + '</td>' +
    '<td>' + escapeHtml(item.name) + '</td>' +
    '<td>' + escapeHtml(formatAliases(item.aliases)) + '</td>' +
    '<td>' + escapeHtml(item.group_or_solo) + '</td>' +
    '<td>' + escapeHtml(formatDate(item.added_at)) + '</td>' +
    '<td>' + formatSources(item.source_urls) + '</td>' +
    '<td>' + escapeHtml(item.status) + '</td>' +
    '</tr>';
}

/* 渲染整张表；artists 为空时给出提示行。 */
function renderArtists(artists) {
  const body = document.getElementById('artists-body');
  if (!body) return;
  if (!Array.isArray(artists) || artists.length === 0) {
    body.innerHTML = '<tr><td colspan="7" class="empty">暂无关注对象</td></tr>';
    return;
  }
  body.innerHTML = artists.map(renderArtistRow).join('');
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

/*
 * 读取 artists.json 并渲染。
 * 失败时只在 #error-banner 显示错误，不触碰 #artists-body，旧表格原样保留。
 */
function loadArtists() {
  fetchJson(ARTISTS_URL).then(function (data) {
    const artists = data && Array.isArray(data.artists) ? data.artists : [];
    renderArtists(artists);
    clearError();
  }).catch(function (err) {
    showError(err.message);
  });
}

loadArtists();
