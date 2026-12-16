#!/usr/bin/env node
// 构建产物门禁：零内联、零外链。
// 用法：node scripts/check-dist.mjs [目录，默认 dist]
// 退出码：0 干净；1 有违规；2 目录不存在。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

const root = process.argv[2] ?? 'dist';

const HTML_CHECKS = [
  { re: /<style[\s>]/i, label: '内联 <style> 块' },
  { re: /<script(?![^>]*\bsrc\s*=)[^>]*>/i, label: '无 src 的内联 <script>' },
  { re: /\son[a-z]+\s*=/i, label: 'on* 事件属性' },
  { re: /\sstyle\s*=/i, label: 'style= 属性' },
  { re: /javascript:/i, label: 'javascript: URL' },
  { re: /(?:src|href)\s*=\s*["']?https?:\/\//i, label: 'http(s):// 外链' },
];

const CSS_CHECKS = [
  { re: /url\(\s*["']?https?:\/\//i, label: 'CSS 外部 url()' },
  { re: /@import\s+(?:url\()?\s*["']?https?:\/\//i, label: 'CSS 外部 @import' },
];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function checkFile(file) {
  const ext = extname(file).toLowerCase();
  const checks = ext === '.html' ? HTML_CHECKS : ext === '.css' ? CSS_CHECKS : null;
  if (!checks) return [];
  const text = readFileSync(file, 'utf8');
  return checks.filter((c) => c.re.test(text)).map((c) => ({ file: relative(root, file), label: c.label }));
}

let stat;
try {
  stat = statSync(root);
} catch {
  console.error(`check-dist: 目录不存在：${root}`);
  process.exit(2);
}
if (!stat.isDirectory()) {
  console.error(`check-dist: 不是目录：${root}`);
  process.exit(2);
}

const files = walk(root);
const violations = files.flatMap(checkFile);

if (violations.length > 0) {
  console.error(`check-dist: 发现 ${violations.length} 处违规（目录：${root}）`);
  for (const v of violations) console.error(`  - ${v.file}: ${v.label}`);
  process.exit(1);
}

const html = files.filter((f) => extname(f).toLowerCase() === '.html').length;
const css = files.filter((f) => extname(f).toLowerCase() === '.css').length;
console.log(`check-dist: 干净（${files.length} 个文件，其中 ${html} 个 HTML、${css} 个 CSS；无内联、无外链）`);
