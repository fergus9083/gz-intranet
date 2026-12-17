/*
 * app.js — 密码生成器页面交互层
 *
 * 职责：事件绑定、实时生成、异步竞态控制、遮挡展示、复制反馈、错误提示。
 * 约束：所有计算在浏览器本地完成，不发起任何网络请求，不持久化任何输入。
 */
(function () {
  'use strict';

  var PLACEHOLDER = '请输入记忆密码和区分代号';
  var MASK_CHAR = '•';

  var memoryInput = document.getElementById('memory');
  var keyInput = document.getElementById('key');
  var lengthInput = document.getElementById('length');
  var maskInput = document.getElementById('mask');
  var resultEl = document.getElementById('result');
  var statusEl = document.getElementById('status');
  var copyBtn = document.getElementById('copyBtn');
  var versionGroup = document.getElementById('versionGroup');
  var presets = document.getElementById('presets');

  // 当前版本：默认新版。当前完整（未遮挡）密码：空表示无有效结果。
  var currentVersion = 'new';
  var currentFullCode = '';
  // 递增序号：异步生成返回时若序号已过期则丢弃，防止竞态覆盖。
  var generationSeq = 0;
  var statusTimer = null;

  /* ---------- 长度：夹到 4–32 ---------- */

  function readLength() {
    var n = parseInt(lengthInput.value, 10);
    if (isNaN(n)) return null;
    if (n < 4) n = 4;
    if (n > 32) n = 32;
    return n;
  }

  function clampLengthField() {
    var n = readLength();
    if (n !== null) lengthInput.value = String(n);
    syncPresetHighlight();
  }

  /* ---------- 选中态同步 ---------- */

  function syncPresetHighlight() {
    var n = readLength();
    var buttons = presets.querySelectorAll('button[data-len]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(n !== null && buttons[i].getAttribute('data-len') === String(n)));
    }
  }

  function syncVersionHighlight() {
    var buttons = versionGroup.querySelectorAll('button[data-version]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].getAttribute('data-version') === currentVersion));
    }
  }

  /* ---------- 状态提示 ---------- */

  function showStatus(message, isError) {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    statusEl.textContent = message;
    if (isError) {
      statusEl.classList.add('status-error');
    } else {
      statusEl.classList.remove('status-error');
    }
    var duration = isError ? 5000 : 1800;
    statusTimer = setTimeout(function () {
      statusEl.textContent = '';
      statusEl.classList.remove('status-error');
      statusTimer = null;
    }, duration);
  }

  function clearStatus() {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    statusEl.textContent = '';
    statusEl.classList.remove('status-error');
  }

  /* ---------- 结果展示：遮挡 / 完整 ---------- */

  function renderResult(full) {
    if (!full) {
      resultEl.textContent = PLACEHOLDER;
      resultEl.classList.add('result-placeholder');
      return;
    }
    resultEl.classList.remove('result-placeholder');
    var n = full.length;
    if (maskInput.checked && n > 6) {
      resultEl.textContent = full.slice(0, 3) + new Array(n - 5).join(MASK_CHAR) + full.slice(-3);
    } else {
      resultEl.textContent = full;
    }
  }

  /* ---------- 实时生成 ---------- */

  function regenerate() {
    var memory = memoryInput.value;
    var key = keyInput.value;
    var n = readLength();

    // 记忆密码或区分代号为空、或长度无效：占位文案，复制无动作。
    if (!memory || !key || n === null) {
      generationSeq++; // 使任何在途异步结果失效
      currentFullCode = '';
      renderResult('');
      return;
    }

    var seq = ++generationSeq;
    var task;
    try {
      if (!window.PasswordCrypto) {
        throw new Error('算法模块未加载');
      }
      if (currentVersion === 'old') {
        task = Promise.resolve(window.PasswordCrypto.generateOld(memory, key, n));
      } else {
        task = Promise.resolve(window.PasswordCrypto.generateNew(memory, key, n));
      }
    } catch (err) {
      currentFullCode = '';
      renderResult('');
      showStatus('生成失败：' + errMessage(err), true);
      return;
    }

    task.then(function (full) {
      if (seq !== generationSeq) return; // 丢弃过期结果
      currentFullCode = full;
      renderResult(full);
    }, function (err) {
      if (seq !== generationSeq) return; // 丢弃过期错误
      currentFullCode = '';
      renderResult('');
      showStatus('生成失败：' + errMessage(err), true);
    });
  }

  function errMessage(err) {
    return err && err.message ? err.message : String(err);
  }

  /* ---------- 复制：优先 navigator.clipboard，回退 execCommand ---------- */

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function onCopied() {
    showStatus('已复制', false);
  }

  function onCopyFailed(err) {
    if (fallbackCopy(currentFullCode)) {
      onCopied();
      return;
    }
    showStatus('复制失败：当前环境不允许访问剪贴板' + (err ? '（' + errMessage(err) + '）' : ''), true);
  }

  function copyFull() {
    if (!currentFullCode) return; // 空结果时按钮无动作
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(currentFullCode).then(onCopied, onCopyFailed);
    } else {
      if (fallbackCopy(currentFullCode)) {
        onCopied();
      } else {
        showStatus('复制失败：当前环境不支持剪贴板', true);
      }
    }
  }

  /* ---------- 事件绑定 ---------- */

  memoryInput.addEventListener('input', regenerate);
  keyInput.addEventListener('input', regenerate);

  lengthInput.addEventListener('input', regenerate);
  lengthInput.addEventListener('change', function () {
    clampLengthField();
    regenerate();
  });
  lengthInput.addEventListener('blur', function () {
    clampLengthField();
    regenerate();
  });

  maskInput.addEventListener('change', function () {
    renderResult(currentFullCode);
  });

  copyBtn.addEventListener('click', copyFull);

  versionGroup.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button[data-version]') : null;
    if (!btn) return;
    currentVersion = btn.getAttribute('data-version');
    syncVersionHighlight();
    regenerate();
  });

  presets.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button[data-len]') : null;
    if (!btn) return;
    lengthInput.value = btn.getAttribute('data-len');
    syncPresetHighlight();
    regenerate();
  });

  /* ---------- 初始化 ---------- */

  syncVersionHighlight();
  syncPresetHighlight();
  renderResult('');
  clearStatus();
})();
