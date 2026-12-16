import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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

test('目录不存在返回 2', () => {
  const res = spawnSync(process.execPath, [script, join(tmpdir(), 'definitely-not-there-xyz')], { encoding: 'utf8' });
  assert.equal(res.status, 2);
});
