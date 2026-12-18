// 把视觉回归门禁接入 npm test（新增测试组，不改动原有 64 测）。
// 没有本机 Chrome 时跳过（脚本本身单独运行仍会非零退出）；有 Chrome 时真实跑
// 1440 / 375 两视口并断言报告内各项实测值在阈值内。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const chrome = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).find((candidate) => existsSync(candidate));

test('视觉回归：1440/375 双视口、按月/按城市两图，canvas 对比度/重叠/居中/近白/帧差全绿',
  { timeout: 240000, skip: chrome ? false : '本机无 Chrome' }, async () => {
    const out = mkdtempSync(join(tmpdir(), 'ct-vr-test-'));
    try {
      const { stdout } = await exec(process.execPath,
        [join(root, 'scripts/visual-regression.mjs'), '--out', out],
        { cwd: root, timeout: 220000, maxBuffer: 4 * 1024 * 1024 });
      assert.match(stdout, /视觉回归：全绿/);
      const report = JSON.parse(readFileSync(join(out, 'vr-report.json'), 'utf8'));
      assert.equal(report.passed, true);
      assert.equal(report.config.passed, true);
      assert.ok(report.config.contrast >= 4.5);
      assert.equal(report.viewports.length, 2);
      for (const viewport of report.viewports) {
        assert.equal(viewport.passed, true, `${viewport.viewport}: ${viewport.failures.join('; ')}`);
        assert.ok(viewport.overlap.maxAreaPx2 <= 20);
        assert.ok(viewport.centering.maxOffsetPx <= 2);
        assert.ok(viewport.nearWhite.ratio <= 0.5);
        assert.ok(viewport.pixelDiff.ratio <= 0.1);
        assert.equal(viewport.strips.length, 2); // 按月 / 按城市
        for (const strip of viewport.strips) {
          assert.ok(strip.xAxis.p10 >= 4.5, `${viewport.viewport} ${strip.chart} X 轴 ${strip.xAxis.p10}`);
          assert.ok(strip.yAxis.p10 >= 4.5, `${viewport.viewport} ${strip.chart} Y 轴 ${strip.yAxis.p10}`);
        }
        assert.equal(viewport.duplicateLabels.length, 0);
      }
    } finally {
      try { rmSync(out, { recursive: true, force: true }); } catch { /* 尽力而为 */ }
    }
  });
