'use strict';

/*
 * 软件追踪管理列表前端：定时读取内网只读 JSON 并渲染表格。
 * 仅两个同源网络请求（data/status.json 与 data/history.json）；无写入接口。
 * 失败时显示可读错误并保留上次渲染。
 */
(function () {
  var REFRESH_MS = 60 * 1000;
  var STATUS_URL = 'data/status.json';
  var HISTORY_URL = 'data/history.json';

  var softwareBody = document.getElementById('softwareBody');
  var historyBody = document.getElementById('historyBody');
  var softwareError = document.getElementById('softwareError');
  var historyError = document.getElementById('historyError');

  var STATUS_LABELS = {
    active: '追踪中',
    done: '已命中',
    query_failed: '查询失败'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function textCell(value) {
    return '<td>' + escapeHtml(value == null || value === '' ? '—' : value) + '</td>';
  }

  function linkCell(url) {
    var safe = String(url == null ? '' : url);
    if (/^https?:\/\//i.test(safe)) {
      return '<td><a class="data-link" href="' + escapeHtml(safe) +
        '" target="_blank" rel="noopener noreferrer">依据链接</a></td>';
    }
    return textCell(safe);
  }

  function showError(el, message) {
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
  }

  function clearError(el) {
    if (!el) return;
    el.textContent = '';
    el.hidden = true;
  }

  function renderSoftware(items) {
    if (!softwareBody) return;
    if (!Array.isArray(items) || items.length === 0) {
      softwareBody.innerHTML = '<tr><td colspan="6" class="table-empty">暂无追踪软件</td></tr>';
      return;
    }
    var html = '';
    items.forEach(function (item) {
      var status = String(item.status || '');
      var label = STATUS_LABELS[status] || (status || '未知');
      var tagClass = status === 'done' ? 'tag-done'
        : (status === 'query_failed' ? 'tag-failed' : 'tag-active');
      html += '<tr>' +
        textCell(item.name) +
        textCell(item.tracking_target) +
        '<td><span class="tag ' + tagClass + '">' + escapeHtml(label) + '</span></td>' +
        textCell(item.latest_version) +
        textCell(item.last_check_time) +
        textCell(item.evidence_summary) +
        '</tr>';
    });
    softwareBody.innerHTML = html;
  }

  function renderHistory(items) {
    if (!historyBody) return;
    if (!Array.isArray(items) || items.length === 0) {
      historyBody.innerHTML = '<tr><td colspan="7" class="table-empty">暂无通知记录</td></tr>';
      return;
    }
    var sorted = items.slice().sort(function (a, b) {
      return String(b.time || '').localeCompare(String(a.time || ''));
    });
    var html = '';
    sorted.forEach(function (item) {
      var result = String(item.result || '');
      var resultClass = result === '已发布' ? 'tag-done'
        : (result === '查询失败' ? 'tag-failed' : 'tag-pending');
      html += '<tr>' +
        textCell(item.time) +
        textCell(item.software) +
        '<td><span class="tag ' + resultClass + '">' + escapeHtml(result) + '</span></td>' +
        textCell(item.version) +
        linkCell(item.link) +
        textCell(item.push) +
        textCell(item.evidence) +
        '</tr>';
    });
    historyBody.innerHTML = html;
  }

  /* 仅此一个请求入口，被下方两个固定 URL 各调用一次。 */
  function fetchJson(url) {
    return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (resp) {
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }
      return resp.json();
    });
  }

  function loadStatus() {
    return fetchJson(STATUS_URL).then(function (data) {
      var items = Array.isArray(data)
        ? data
        : (data && Array.isArray(data.software) ? data.software : []);
      renderSoftware(items);
      clearError(softwareError);
    }).catch(function (err) {
      showError(softwareError, '读取 status.json 失败：' + err.message +
        '。请通过 Tailscale HTTPS 打开（本地 file:// 预览无法读取内网数据）。');
      /* 保留上次渲染，不清空表格。 */
    });
  }

  function loadHistory() {
    return fetchJson(HISTORY_URL).then(function (data) {
      var items = Array.isArray(data)
        ? data
        : (data && Array.isArray(data.history) ? data.history : []);
      renderHistory(items);
      clearError(historyError);
    }).catch(function (err) {
      showError(historyError, '读取 history.json 失败：' + err.message +
        '。请通过 Tailscale HTTPS 打开（本地 file:// 预览无法读取内网数据）。');
      /* 保留上次渲染，不清空表格。 */
    });
  }

  function refresh() {
    loadStatus();
    loadHistory();
  }

  if (window.location.protocol === 'file:') {
    showError(softwareError, '本地 file:// 预览无法读取 JSON：请经 Tailscale HTTPS 访问。');
    showError(historyError, '本地 file:// 预览无法读取 JSON：请经 Tailscale HTTPS 访问。');
    return;
  }

  refresh();
  window.setInterval(refresh, REFRESH_MS);
}());
