import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('./check-dist.mjs', import.meta.url));

function run(files) {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-'));
  try {
    for (const [name, content] of Object.entries(files)) {
      const full = join(dir, name);
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, content);
    }
    const res = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    return { code: res.status, stderr: res.stderr, stdout: res.stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('干净产物通过', () => {
  const res = run({
    'index.html': '<!doctype html><link rel="stylesheet" href="/_astro/x.css"><script src="/_astro/x.js"></script>',
    '_astro/x.css': 'body{color:#fff}',
  });
  assert.equal(res.code, 0, res.stderr);
});

test('内联 <style> 失败', () => {
  assert.equal(run({ 'index.html': '<style>body{}</style>' }).code, 1);
});

test('无 src 的 <script> 失败', () => {
  assert.equal(run({ 'index.html': '<script>alert(1)</script>' }).code, 1);
});

test('on* 事件属性失败', () => {
  assert.equal(run({ 'index.html': '<button onclick="x()">x</button>' }).code, 1);
});

test('style= 属性失败', () => {
  assert.equal(run({ 'index.html': '<div style="color:red"></div>' }).code, 1);
});

test('javascript: URL 失败', () => {
  assert.equal(run({ 'index.html': '<a href="javascript:void(0)">x</a>' }).code, 1);
});

test('http(s):// 外链失败', () => {
  assert.equal(run({ 'index.html': '<link rel="stylesheet" href="https://cdn.example/x.css">' }).code, 1);
});

test('CSS 外部 url() 失败', () => {
  assert.equal(run({ '_astro/x.css': 'body{background:url(https://cdn.example/x.png)}' }).code, 1);
});

test('协议相对 //host 外链失败', () => {
  assert.equal(run({ 'index.html': '<script src="//cdn.example.com/x.js"></script>' }).code, 1);
});

test('srcset 外链失败', () => {
  assert.equal(run({ 'index.html': '<img srcset="https://cdn.example/x.png 1x, /a.png 2x">' }).code, 1);
});

test('meta refresh 外链失败', () => {
  assert.equal(run({ 'index.html': '<meta http-equiv="refresh" content="0;url=https://cdn.example/x">' }).code, 1);
});

test('object data 外链失败', () => {
  assert.equal(run({ 'index.html': '<object data="https://cdn.example/x.swf"></object>' }).code, 1);
});

test('form action 外链失败', () => {
  assert.equal(run({ 'index.html': '<form action="https://cdn.example/post"></form>' }).code, 1);
});

test('iframe src 外链失败', () => {
  assert.equal(run({ 'index.html': '<iframe src="https://cdn.example/frame"></iframe>' }).code, 1);
});

test('base href 外链失败', () => {
  assert.equal(run({ 'index.html': '<base href="https://cdn.example/">' }).code, 1);
});

test('HTML 实体编码的 https 外链失败', () => {
  assert.equal(run({ 'index.html': '<a href="https&#58;//cdn.example/x">x</a>' }).code, 1);
});

test('HTML 实体编码的 javascript: 失败', () => {
  assert.equal(run({ 'index.html': '<a href="javascript&#58;alert(1)">x</a>' }).code, 1);
});

test('属性值前有空白的外链失败', () => {
  assert.equal(run({ 'index.html': '<a href="  https://cdn.example/x">x</a>' }).code, 1);
});

test('CSS 协议相对 url() 失败', () => {
  assert.equal(run({ '_astro/x.css': 'body{background:url(//cdn.example/x.png)}' }).code, 1);
});

test('CSS @import https 失败', () => {
  assert.equal(run({ '_astro/x.css': '@import "https://cdn.example/x.css";' }).code, 1);
});

test('CSS @import 协议相对失败', () => {
  assert.equal(run({ '_astro/x.css': '@import url(//cdn.example/x.css);' }).code, 1);
});

test('目录不存在返回 2', () => {
  const res = spawnSync(process.execPath, [script, join(tmpdir(), 'definitely-not-there-xyz')], { encoding: 'utf8' });
  assert.equal(res.status, 2);
});

test('符号链接不被跟随（不越出 dist 检查）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-'));
  const outside = mkdtempSync(join(tmpdir(), 'check-dist-out-'));
  try {
    writeFileSync(join(outside, 'evil.html'), '<script>alert(1)</script>');
    writeFileSync(join(dir, 'index.html'), '<!doctype html>');
    symlinkSync(join(outside, 'evil.html'), join(dir, 'link.html'));
    const res = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('未闭合的超长 url( 不拖垮解析', () => {
  const res = run({ '_astro/x.css': `body{background:url(${'a'.repeat(200000)}` });
  assert.equal(res.code, 0, res.stderr);
});

test('干净 JS 通过', () => {
  const res = run({
    'index.html': '<!doctype html><script src="/_astro/x.js"></script>',
    '_astro/x.js': 'document.documentElement.dataset.pointer = "full";',
  });
  assert.equal(res.code, 0, res.stderr);
});

test('JS 同源 fetch（相对路径 / 变量）通过', () => {
  assert.equal(run({ '_astro/x.js': 'const r = fetch("/api");' }).code, 0);
  assert.equal(run({ '_astro/x.js': 'const u = "data/status.json"; const r = fetch(u);' }).code, 0);
});

test('JS fetch 外链失败', () => {
  const res = run({ '_astro/x.js': 'const r = fetch("https://cdn.example/x");' });
  assert.equal(res.code, 1);
  assert.match(res.stderr, /fetch 外链/);
});

test('JS XMLHttpRequest 失败', () => {
  assert.equal(run({ '_astro/x.js': 'new XMLHttpRequest();' }).code, 1);
});

test('JS WebSocket 失败', () => {
  assert.equal(run({ '_astro/x.js': 'new WebSocket("wss://example");' }).code, 1);
});

test('JS 非网络 URL 字面量（XML 命名空间 / 库警告文案）通过', () => {
  const res = run({
    '_astro/x.js': 'const ns = "http://www.w3.org/2000/svg"; const tip = "see https://momentjs.com/guides/#/warnings/js-date/ for details";',
  });
  assert.equal(res.code, 0, res.stderr);
});

test('JS 资源属性赋外链失败', () => {
  const res = run({ '_astro/x.js': 'el.src = "https://cdn.example/x.js";' });
  assert.equal(res.code, 1);
  assert.match(res.stderr, /资源属性外链/);
});

test('JS 动态 import 外链失败', () => {
  const res = run({ '_astro/x.js': 'const m = await import("https://cdn.example/x.mjs");' });
  assert.equal(res.code, 1);
  assert.match(res.stderr, /动态 import 外链/);
});

test('JS 跳转外链失败', () => {
  const res = run({ '_astro/x.js': 'window.location.href = "https://cdn.example/x";' });
  assert.equal(res.code, 1);
  assert.match(res.stderr, /跳转外链/);
});

test('JS 中 prefetch 之类前缀不误报', () => {
  const res = run({ '_astro/x.js': 'const prefetch = 1; const n = 2;' });
  assert.equal(res.code, 0, res.stderr);
});

test('mjs 产物同样检查', () => {
  assert.equal(run({ '_astro/x.mjs': 'export const load = () => fetch("https://cdn.example/x");' }).code, 1);
});
