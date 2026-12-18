#!/usr/bin/env node
// 构建产物门禁：零内联、零外链。
// 用法：node scripts/check-dist.mjs [目录，默认 dist]
// 退出码：0 干净；1 有违规；2 目录不存在。
import { readdirSync, readFileSync, statSync, lstatSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = process.argv[2] ?? 'dist';

const HTML_CHECKS = [
  { re: /<style[\s>]/i, label: '内联 <style> 块' },
  { re: /<script(?![^>]*\bsrc\s*=)[^>]*>/i, label: '无 src 的内联 <script>' },
  { re: /\son[a-z]+\s*=/i, label: 'on* 事件属性' },
  { re: /\sstyle\s*=/i, label: 'style= 属性' },
];

// 产物 JS 的零外链检查：只拦「真实网络请求 / 资源加载目标」。
// 不拦非网络的 URL 字面量：W3C XML 命名空间（如 http://www.w3.org/2000/svg）
// 与库自带文档/警告文案（moment / vis-timeline / uPlot）只是字符串常量，不发请求，
// 不属于「外部 CDN / 字体 / 遥测」。改判定为「请求意图」而非「字面量出现」。
// HTML/CSS 的外链判定（下方 htmlUrlViolations / cssUrlViolations）保持严格不变。
const JS_CHECKS = [
  // 同源 fetch 允许（本页需求：只读同源 data/*.json）；外链 fetch 拦截。
  // 相对路径 / 变量入参放行，运行期「无外部主机」由 S5/S7 DevTools 实测兜底。
  { re: /\bfetch\s*\(\s*["'`]\s*(?:https?:)?\/\//i, label: 'fetch 外链' },
  { re: /\bXMLHttpRequest\b/, label: 'XMLHttpRequest 网络请求' },
  { re: /\bWebSocket\b/, label: 'WebSocket 网络连接' },
  { re: /\bEventSource\b/, label: 'EventSource 网络连接' },
  { re: /\bnavigator\.sendBeacon\s*\(/, label: 'sendBeacon 网络请求' },
  { re: /\bimport\s*\(\s*["'`]\s*https?:\/\//i, label: '动态 import 外链' },
  { re: /\bnew\s+(?:Worker|SharedWorker|Image|Audio)\s*\(\s*["'`]\s*https?:\/\//i, label: 'Worker/媒体 外链资源' },
  { re: /\b(?:src|href|action|poster|data)\s*=\s*["'`]\s*https?:\/\//i, label: '资源属性外链' },
  { re: /\b(?:location|document\.location|window\.location)\s*(?:\.href)?\s*=\s*["'`]\s*https?:\/\//i, label: '跳转外链' },
  { re: /\bwindow\.open\s*\(\s*["'`]\s*https?:\/\//i, label: 'window.open 外链' },
];

const JS_EXTS = new Set(['.js', '.mjs', '.cjs']);

// 会携带 URL 的属性；srcset 单独拆成多个候选。
const URL_ATTRS = new Set(['src', 'href', 'data', 'action', 'srcset', 'poster', 'formaction', 'xlink:href']);

// HTML 实体：只解常见的命名实体与全部数字实体，够用于门禁的对抗形态。
const NAMED_ENTITIES = {
  colon: ':',
  sol: '/',
  tab: '\t',
  newline: '\n',
  amp: '&',
  lpar: '(',
  rpar: ')',
  num: '#',
  period: '.',
  quest: '?',
  equals: '=',
};

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => {
      const decoded = NAMED_ENTITIES[name.toLowerCase()];
      return decoded === undefined ? match : decoded;
    });
}

// 判定单个 URL 值是否指向站外 / 可执行协议。
// 先解实体再去掉全部空白与控制字符，防 `java\tscript:`、前导空白、`https&#58;//` 之类的绕过。
function externalUrl(value) {
  const compact = decodeEntities(value).replace(/[\u0000-\u0020\u007f]+/g, '');
  const lower = compact.toLowerCase();
  if (lower.startsWith('javascript:')) return 'javascript: URL';
  if (lower.startsWith('//')) return '协议相对外链（//host）';
  if (/^https?:\/\//.test(lower)) return 'http(s):// 外链';
  return null;
}

// 扫描标签（引号内的 `>` 不会截断标签），逐个属性检查。
function* scanTags(text) {
  let i = text.indexOf('<');
  while (i !== -1) {
    const open = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(text.slice(i));
    if (!open) {
      i = text.indexOf('<', i + 1);
      continue;
    }
    let j = i + open[0].length;
    let quote = null;
    while (j < text.length) {
      const c = text[j];
      if (quote) {
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '>') {
        break;
      }
      j += 1;
    }
    yield { tag: open[1].toLowerCase(), attrText: text.slice(i + open[0].length, j) };
    i = text.indexOf('<', j + 1);
  }
}

const ATTR_RE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attrMap(attrText) {
  const attrs = new Map();
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(attrText))) {
    attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function htmlUrlViolations(text) {
  const out = [];
  for (const { tag, attrText } of scanTags(text)) {
    const attrs = attrMap(attrText);
    for (const [name, value] of attrs) {
      if (!URL_ATTRS.has(name)) continue;
      if (name === 'srcset') {
        for (const candidate of value.split(',')) {
          const url = candidate.trim().split(/\s+/)[0] ?? '';
          const problem = externalUrl(url);
          if (problem) out.push(`${problem}（srcset）`);
        }
      } else {
        const problem = externalUrl(value);
        if (problem) out.push(`${problem}（${name}）`);
      }
    }
    if (tag === 'meta' && (attrs.get('http-equiv') ?? '').trim().toLowerCase() === 'refresh') {
      const decoded = decodeEntities(attrs.get('content') ?? '');
      const withUrl = /url\s*=\s*([^;]*)/i.exec(decoded);
      const target = withUrl ? withUrl[1] : decoded.split(';').slice(1).join(';');
      const problem = externalUrl(target);
      if (problem) out.push(`${problem}（meta refresh）`);
    }
  }
  return out;
}

function cssUrlViolations(text) {
  const out = [];
  const urlRe = /url\(\s*(?:"([^"]{0,4096})"|'([^']{0,4096})'|([^)]{0,4096}?))\s*\)/gi;
  let m;
  while ((m = urlRe.exec(text))) {
    const problem = externalUrl(m[1] ?? m[2] ?? m[3] ?? '');
    if (problem) out.push(`${problem}（CSS url()）`);
  }
  const importRe = /@import\s+(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^;)\s]+))/gi;
  while ((m = importRe.exec(text))) {
    const problem = externalUrl(m[1] ?? m[2] ?? m[3] ?? '');
    if (problem) out.push(`${problem}（CSS @import）`);
  }
  return out;
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) continue; // 不跟随链接，避免检查越出 dist
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function checkFile(file) {
  const ext = extname(file).toLowerCase();
  const isHtml = ext === '.html';
  const isCss = ext === '.css';
  const isJs = JS_EXTS.has(ext);
  if (!isHtml && !isCss && !isJs) return [];
  const text = readFileSync(file, 'utf8');
  const labels = [];
  if (isHtml) {
    for (const check of HTML_CHECKS) {
      if (check.re.test(text)) labels.push(check.label);
    }
    labels.push(...htmlUrlViolations(text));
  } else if (isCss) {
    labels.push(...cssUrlViolations(text));
  } else {
    for (const check of JS_CHECKS) {
      if (check.re.test(text)) labels.push(check.label);
    }
  }
  return labels.map((label) => ({ file: relative(root, file), label }));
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

// 设计规范机器可判定项（README §Design constraints 第 3/7/9 条）。
// 与产物检查同属一条门禁：人不读 README 也会被这里拦下。
const designViolations = [];

// 第 3 条：tools.ts 是工具卡唯一数据源，六个 id/href 不得增删或改名。
const EXPECTED_TOOLS = [
  ['password-generator', '/password-generator/'],
  ['software-tracker', '/software-tracker/'],
  ['birthday', '/birthday/'],
  ['concert-tracker', '/concert-tracker/'],
  ['go-quota', '/go-quota/'],
  ['ai-radar', '/ai-radar/'],
];
const toolsFile = 'src/data/tools.ts';
if (!existsSync(toolsFile)) {
  designViolations.push(`${toolsFile}: 缺失（工具卡唯一数据源）`);
} else {
  const src = readFileSync(toolsFile, 'utf8');
  const pairs = [...src.matchAll(/id:\s*'([^']+)'[\s\S]*?href:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]);
  if (pairs.length !== EXPECTED_TOOLS.length ||
      EXPECTED_TOOLS.some(([id, href], i) => pairs[i]?.[0] !== id || pairs[i]?.[1] !== href)) {
    designViolations.push(`${toolsFile}: 六个工具卡 id/href 与 README §Design constraints 第 3 条不一致`);
  }
}

// 第 9 条：software-tracker 保持旧侧现状，不迁移到新侧。
for (const p of ['src/pages/software-tracker.astro', 'dist/software-tracker']) {
  if (existsSync(p)) designViolations.push(`${p}: software-tracker 不重构/不迁移，禁止新增新侧页面`);
}

// 第 7 条：核心资源 gzip 合计 ≤ 200KB（vendor 目录不计入核心）。
const coreBytes = files
  .filter((f) => !relative(root, f).split(/[\\/]/).includes('vendor'))
  .reduce((sum, f) => sum + gzipSync(readFileSync(f)).length, 0);
if (coreBytes > 200 * 1024) {
  designViolations.push(`核心资源 gzip 合计 ${coreBytes}B > 200KB`);
}

if (designViolations.length > 0) {
  console.error(`check-dist: 设计规范违规 ${designViolations.length} 处`);
  for (const v of designViolations) console.error(`  - ${v}`);
  process.exit(1);
}

const html = files.filter((f) => extname(f).toLowerCase() === '.html').length;
const css = files.filter((f) => extname(f).toLowerCase() === '.css').length;
const js = files.filter((f) => JS_EXTS.has(extname(f).toLowerCase())).length;
console.log(`check-dist: 干净（${files.length} 个文件，其中 ${html} 个 HTML、${css} 个 CSS、${js} 个 JS；无内联、无外链、JS 无网络；核心 gzip ${(coreBytes / 1024).toFixed(1)}KB ≤ 200KB；六 href 与 software-tracker 范围符合 README 规范）`);
