import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveProfile,
  profileFeatures,
  needsPointer,
  formatCoordinate,
} from '../src/scripts/pointer-mode.js';

test('reduced 优先于 full 与 touch', () => {
  assert.equal(resolveProfile({ reducedMotion: true, hover: true, finePointer: true }), 'reduced');
  assert.equal(resolveProfile({ reducedMotion: true, hover: false, finePointer: false }), 'reduced');
});

test('精细指针且可 hover 为 full', () => {
  assert.equal(resolveProfile({ hover: true, finePointer: true }), 'full');
});

test('粗指针或无 hover 为 touch', () => {
  assert.equal(resolveProfile({ hover: false, finePointer: true }), 'touch');
  assert.equal(resolveProfile({ hover: true, finePointer: false }), 'touch');
  assert.equal(resolveProfile(), 'touch');
});

test('特性表：只有 full 四层全开', () => {
  assert.deepEqual(profileFeatures('full'), {
    reveal: true,
    spotlight: true,
    crosshair: true,
    readout: true,
  });
  for (const profile of ['touch', 'reduced']) {
    const features = profileFeatures(profile);
    assert.equal(Object.values(features).some(Boolean), false, profile);
  }
  assert.equal(needsPointer('full'), true);
  assert.equal(needsPointer('touch'), false);
  assert.equal(needsPointer('reduced'), false);
});

test('坐标格式化：负数 / NaN / Infinity 钳到 0', () => {
  assert.equal(formatCoordinate(-12), '0');
  assert.equal(formatCoordinate(NaN), '0');
  assert.equal(formatCoordinate(Infinity), '0');
  assert.equal(formatCoordinate(-Infinity), '0');
});

test('坐标格式化：超四位不截断', () => {
  assert.equal(formatCoordinate(12345), '12345');
  assert.equal(formatCoordinate(9999.6), '10000');
});

test('坐标格式化：取整与字符串输入', () => {
  assert.equal(formatCoordinate(12.4), '12');
  assert.equal(formatCoordinate(12.6), '13');
  assert.equal(formatCoordinate('7'), '7');
  assert.equal(formatCoordinate(0), '0');
});
